// A small closed-loop HTTP/1.1 load generator: C keep-alive connections, each sends one request,
// reads the whole reply (Content-Length), and repeats. Raw TCP + bufio, so it costs far less CPU
// than a net/http client. Prints requests/s and latency percentiles as one JSON line.
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"os"
	"sort"
	"strconv"
	"sync"
	"sync/atomic"
	"time"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "server")
	conns := flag.Int("c", 64, "connections")
	dur := flag.Duration("d", 10*time.Second, "measured duration")
	warm := flag.Duration("w", 2*time.Second, "warm-up")
	path := flag.String("path", "/hello", "path")
	body := flag.Int("body", 0, "POST body bytes (0 = GET)")
	flag.Parse()

	var req []byte
	if *body > 0 {
		payload := bytes.Repeat([]byte("x"), *body)
		req = append([]byte(fmt.Sprintf("POST %s HTTP/1.1\r\nHost: x\r\nContent-Length: %d\r\n\r\n", *path, *body)), payload...)
	} else {
		req = []byte(fmt.Sprintf("GET %s HTTP/1.1\r\nHost: x\r\n\r\n", *path))
	}

	var measuring, stop atomic.Bool
	var errs atomic.Int64
	lats := make([][]uint32, *conns)
	var wg sync.WaitGroup
	for i := 0; i < *conns; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			c, err := net.Dial("tcp", *addr)
			if err != nil {
				errs.Add(1)
				return
			}
			defer c.Close()
			r := bufio.NewReaderSize(c, 64<<10)
			local := make([]uint32, 0, 1<<16)
			for !stop.Load() {
				t0 := time.Now()
				if _, err := c.Write(req); err != nil {
					errs.Add(1)
					return
				}
				if err := readReply(r); err != nil {
					errs.Add(1)
					return
				}
				if measuring.Load() {
					local = append(local, uint32(time.Since(t0).Microseconds()))
				}
			}
			lats[i] = local
		}(i)
	}
	time.Sleep(*warm)
	measuring.Store(true)
	t0 := time.Now()
	time.Sleep(*dur)
	measuring.Store(false)
	elapsed := time.Since(t0)
	stop.Store(true)
	wg.Wait()

	var all []uint32
	for _, l := range lats {
		all = append(all, l...)
	}
	sort.Slice(all, func(a, b int) bool { return all[a] < all[b] })
	pct := func(p float64) float64 {
		if len(all) == 0 {
			return 0
		}
		return float64(all[int(float64(len(all)-1)*p)]) / 1000
	}
	out := map[string]any{
		"requests": len(all), "rps": float64(len(all)) / elapsed.Seconds(), "errors": errs.Load(),
		"p50_ms": pct(0.50), "p90_ms": pct(0.90), "p99_ms": pct(0.99), "max_ms": pct(1),
	}
	json.NewEncoder(os.Stdout).Encode(out)
}

func readReply(r *bufio.Reader) error {
	n := -1
	first := true
	for {
		line, err := r.ReadSlice('\n')
		if err != nil {
			return err
		}
		if first {
			if !bytes.HasPrefix(line, []byte("HTTP/1.1 200")) {
				return fmt.Errorf("bad status: %q", line)
			}
			first = false
			continue
		}
		if len(line) <= 2 {
			break
		}
		if len(line) > 16 && (line[0] == 'C' || line[0] == 'c') && bytes.EqualFold(line[:15], []byte("Content-Length:")) {
			n, err = strconv.Atoi(string(bytes.TrimSpace(line[15:])))
			if err != nil {
				return err
			}
		}
	}
	if n < 0 {
		return fmt.Errorf("no content-length")
	}
	_, err := r.Discard(n)
	if err == io.EOF {
		return io.ErrUnexpectedEOF
	}
	return err
}
