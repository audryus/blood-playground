# todo-tui

A small to-do list for the terminal, built with Blood's `tui` package.

```
make run      # open it
make test     # 6 tests, no terminal needed
make build    # release binary: build/todo
make check    # blood check + blood lint
```

| Key | Does |
|---|---|
| up / down, `j` / `k` | move |
| space, Enter | mark done / not done |
| `d`, Delete | delete the task |
| `c` | remove every done task |
| `q`, Esc, Ctrl-C | quit |

The tasks live in memory only: they reset each time you start it.

- `main.blood`: the state, the key handling and `draw`.
- `main_tests.blood`: tests for the logic, and a headless screen test with `tui.TestApp`.
- `package.blood`: `tui` needs `.Env` and FFI to control the terminal, so the `Dep` and `Grant` allow both.
