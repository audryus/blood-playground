# pg-tx: Postgres, a pool, one transaction per request

A small bank over HTTP. It shows the usual backend pattern in Blood:

1. a request comes in,
2. it takes a connection from a pool,
3. it runs its queries in one transaction,
4. **commit** if everything worked, **rollback** if anything failed,
5. and the connection goes back to the pool.

It is the same pattern as callmeback's Go code (`TxManager.Within` + `Database.Acquire`), so
the two can be read side by side.

## Run it

```sh
cp .env.example .env     # put your DATABASE_URL in it
make run                 # http://127.0.0.1:8090
```

The server creates a schema `blood_poc` with two tables, and touches nothing else in the
database. Then:

```sh
curl -X POST localhost:8090/reset                     # alice 10000, bob 5000, carol 0 (cents)
curl localhost:8090/accounts
curl -X POST localhost:8090/transfers -d '{"from":"alice","to":"bob","amount":2500}'
curl localhost:8090/transfers
```

| Method | Path         | Answer                                                  |
|--------|--------------|---------------------------------------------------------|
| GET    | `/accounts`  | every account and its balance                           |
| GET    | `/transfers` | the transfers that went through, newest first           |
| POST   | `/transfers` | `{"from","to","amount"}`; `201` and the new log entry   |
| POST   | `/reset`     | `204`, back to the three starting accounts              |

### See a rollback

A transfer runs three statements: write the log row, take the money from `from`, give it to
`to`. Send money to an account that does not exist:

```sh
curl -X POST localhost:8090/transfers -d '{"from":"alice","to":"zed","amount":1000}'
# 404 {"code":"no_account","message":"no account is called 'zed': nothing was moved"}
```

By the time the third statement finds no `zed`, the first two have already run. The rollback
undoes them: alice still has her money, and `/transfers` has no such row.

The other ways a transfer fails:

| Request                              | Answer | Who refuses                          |
|--------------------------------------|--------|--------------------------------------|
| more money than `from` has           | 409    | Postgres: `CHECK (balance >= 0)`     |
| an account that does not exist       | 404    | `transfer`: an `UPDATE` hit 0 rows   |
| amount 0 or less, or paying yourself | 400    | `transfer`, before any query         |
| a body that is not a transfer        | 422    | `pkg/http`'s `req.json()`            |
| every connection in use              | 503    | the pool                             |

## Go next to Blood

| callmeback (Go)                               | here (Blood)                                     |
|-----------------------------------------------|--------------------------------------------------|
| `pgxpool.Pool`                                | `pool.Pool<pg.Conn>` behind a `Mutex` (`db.blood`) |
| `callmeback.Database` interface               | `shareable service Db` (`db.blood`)              |
| `postgres.DB` implements it                   | `layer Db.Postgres` implements it                |
| `TxManager.Within(ctx, func(ctx) error)`      | `within { mut c => ... }`                        |
| the tx travels in `ctx`, `Acquire(ctx)` finds it | the tx *is* the `mut c: pg.Conn` the block gets |
| `defer tx.Rollback(ctx)`, then `tx.Commit`    | `c.tx { }` from `pkg/pg` does both               |
| `CallbackService` methods                     | plain functions in `bank.blood`, `mut c` first   |
| `errors.Is(err, ErrX)` in the handler         | one `catch` in `answer` (`routes.blood`)         |
| goroutine per request                         | `pkg/http` worker threads (`.Worker {}` routes)  |

The handler in Go:

```go
err := s.TxManager.Within(ctx, func(ctx context.Context) error {
    locked, err := s.SessionService.LockSession(ctx, session.ID)
    ...
    return s.SessionService.UpdateSessionTokens(ctx, session)
})
```

The handler here (`routes.blood`):

```blood
let t: Transfer = req.json()?
let id = within { mut c => transfer(mut c, t)? }?
```

And `within` itself, the whole thing (`db.blood`):

```blood
pub fn within<T>(body: |mut pg.Conn| -> T from { body } fails E) -> T needs { Db, std.sys.Net, std.sys.Poll } fails { Busy, pg.Error, E } {
    let lease = Db.acquire()?          // a connection from the pool
    defer Db.release(move lease)       // always given back, also on failure
    lease.conn.tx(body)?               // BEGIN, body, COMMIT; ROLLBACK if body fails
}
```

**The big difference: no `ctx`.** In Go, a service called with the wrong `ctx` silently runs
outside the transaction: the comment on `Within` warns about it. Here the transaction is the
connection itself. The functions in `bank.blood` have no `needs { Db }`, so the `mut c` they
are handed is their only way to the database: they cannot end up outside the transaction by
mistake.

**The second difference: the compiler checks the cleanup.** `pg.Conn` and the pool's ticket
are *linear* types: they must be used up exactly once. A code path that forgets to give a
connection back, or to close one at shutdown, does not compile. Go relies on `defer` and
review for that.

## The code

```
pg-tx/
  package.blood     deps (pg, pool, http) and what they may touch
  db.blood          the pool, the Db service, `within`
  bank.blood        schema, accounts, transfer: functions that take `mut c: pg.Conn`
  routes.blood      the four routes, and failures turned into status codes
  main.blood        wiring: config, pool, worker threads, server
  bank_tests.blood  tests against a real database
```

### db.blood: the pool

`pkg/pg` has connections and transactions but no pool. `pkg/pool` has a generic pool that
does only the bookkeeping: `acquire` either hands back an idle connection (`.Reused`) or
reserves a slot (`.Create`) for the caller to open one *outside the lock*. `Db.Postgres` adds
the lock and the connecting:

- `acquire`: an idle connection, or a new one (up to `POOL_SIZE`, 4), or fail `Busy`.
- `release`: a healthy connection goes back to the pool. A closed one, or one still inside a
  transaction, is closed instead. (`pg` marks a connection closed when a rollback fails.)

**Warm-up.** The pool only connects on demand, like `pgxpool` with `MinConns` 0. So `main`
calls `warm_up(POOL_SIZE)` before serving, and the first requests don't pay for TCP and
SCRAM. `warm_up` *holds* all the leases at once (in a linear `Vec`), otherwise `acquire` would
hand back the same idle connection every time, then gives them all back. Counted in
`pg_stat_activity`: 4 sessions open as soon as the server starts, 0 after it stops.

`Db` is a `shareable service` because several worker threads call it at once. That is also
why its layer lists `std.sys.Net, Dns, Poll, Clock, Random, TlsRoots` one by one instead of
`std.sys.Host`: `Host` includes things a worker thread cannot use (signals).

### bank.blood: the queries

Ordinary functions: `setup`, `reset`, `accounts`, `transfers`, `transfer`. Each takes
`mut c: pg.Conn` and does not know whether it is inside a transaction. The caller decides.
Parameters go as `$1, $2` with `pg.Param.text`, never pasted into the SQL. Postgres sends the
values back as text, and `cell` / `cell_i64` read them.

(`$$1` in the Blood strings is a literal `$1`: a single `$` starts Blood's string
interpolation.)

### routes.blood: one place for errors

`run_route` does the work and lets every failure through. `answer` turns them into responses
with one `catch`:

```blood
run_route(route, req) catch {
    Busy {} => ...503,
    NoAccount { name } => ...404,
    BadTransfer { why } => ...400,
    http.Answered { answer } => answer,                       // a bad JSON body: a ready 422
    pg.Error.Server(s) if s.is_check() => ...409,             // the CHECK constraint
    e => ...500,
}
```

Each route is declared `.Worker {}`: `pkg/http` runs it on a worker thread, because a query
blocks until Postgres answers, and the reactor thread must keep serving other connections.
So the four workers run four requests at once, each on its own connection.

`.Worker {}` is a `BodyPlan`: what to do with the request body, and where the handler runs.
`.Buffer`, `.Discard`, `.Spool` and `.Pipe` all run on the reactor; `.Worker` reads the body
into memory and runs the handler on a worker thread. `{}` takes the default body size limit;
`.Worker { max_bytes: .Some(4096) }` would set one.

A route is a method and a path, each pair with its own id. `GET /transfers` and
`POST /transfers` are two routes, so `run_route` is one `match` on the id:

```blood
match route {
    R_LIST_TRANSFERS => ...,      // GET /transfers
    R_CREATE_TRANSFER => ...,     // POST /transfers, 201
    ...
    _ => ...404,
}
```

(A `const` in a `match` arm is compared, not bound as a new name.)

### main.blood: the wiring

From the outside in: `std.sys.Host` and `PoolTasks` (threads), the pool, `Db.Postgres`, a
`setup` that fails early on a bad URL or password, the warm-up, then the worker pool and the
server. On the
way out it stops the workers, waits for them, and closes every pooled connection.

## Tests

```sh
make test
```

Four tests against a real database: a transfer is committed; a transfer to a missing account
rolls back its first two statements (and leaves the connection `Idle`, fit for the pool); an
overdraft is refused by the `CHECK`; a bad amount fails before any query. Without
`DATABASE_URL` they pass without doing anything, the way the Go tests skip without
`CALLMEBACK_TEST_DATABASE_URL`.

They use one plain connection and `c.tx { }`, not the pool. The pool and the HTTP side were
checked by hand with curl: every row of the tables above, plus 60 transfers sent 30 at a time
(all accepted, and the total money stayed 15000).

Blood runs tests in parallel and these all reset the same tables, so each test first takes a
Postgres advisory lock (`pg_advisory_lock(4242)`). The tests take turns.

## Blood things learned on the way

- **A connection is linear.** `let c = pg.connect(..)?` and then an early `?` that skips
  `c.close()` does not compile. `defer c.close()` fixes it.
- **A lock lent to a layer must come from a parameter.** `provide { Db.Postgres(config, conns) }`
  is refused when `conns` is a local of the same function, so `start` makes the pool and
  passes it to `serve`, which provides the layer.
- **A block's `needs` come from where it is written.** A helper that does
  `provide { Db } { body() }` does not give `Db` to `body`. That is why the tests do not go
  through `within`.
- **`catch` gives the value of the whole expression.** To get a `str` out of a failure, the
  success side has to be a `str` too: `try { let _ = f()?; "" } catch { NoAccount { name } => name }`.
- **`pkg/pool` never opens anything.** It hands out tickets, and the caller connects outside
  the lock. A failed connect must `discard` its ticket, or the pool shrinks for good.

## Limits

- `pkg/pg` and its TLS are pre-alpha and unaudited, like all of Blood's crypto. The homelab
  server answers `sslmode=prefer` with plain TCP, so this ran without TLS (the password still
  goes as SCRAM-SHA-256, never in clear).
- `pg.dial_tcp` connects over IPv4 only.
- A known path with the wrong method (`DELETE /transfers`) gets the same `404` as an unknown
  path, not `405 Method Not Allowed`.
- A full pool answers 503 at once instead of waiting. With 4 workers and 4 connections it does
  not happen here.
- The transfer log's ids skip a number after a rollback: Postgres does not roll back
  sequences. That is normal.
- Money is in cents as `bigint`: no decimals, no currencies.
