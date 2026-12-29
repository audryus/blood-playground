# hello: first steps in Blood

The gentlest start in this repo. A tiny program plus small, tested examples of the core
language: structs, enums, "methods", traits, services and layers, Option, Vec and the std
collections. Each file is short and commented, so read them top to bottom.

```sh
blood run     # prints a greeting, a point, a few shapes and the trait demo
blood test    # 13 tests across all files
```

`blood run` prints:

```text
hello from hello
point: 4, 6
circle with area 12
rect with area 10
square with area 9
Good day, Blood.
foo
bar
jesus
```

## Files

| File | What it shows |
|---|---|
| [`main.blood`](main.blood) | The entry point. Calls into `shapes`, provides a service, and plays with a trait (`Lero`), generic fns (`print<T: Lero>`) and a trailing closure (`crazy() { Foo {} }`) |
| [`shapes.blood`](shapes.blood) | `struct` with defaults, "methods" (`Point.new`, `Point.moved`), update syntax (`..p`), `enum` + `match`, a `trait` and its `impl`, a generic fn, and a `service` with two `layer`s picked by `provide` |
| [`streams.blood`](streams.blood) | Java's `Optional` and `Stream`, the Blood way: `Option` (`map`, `filter`, `and_then`, `??`, `if x is .Some(v)`, let-else, `match`) and Vec's eager `filter`, `map`, `fold`, `any`, `all`, `count`, `find`, `for_each` |
| [`collections.blood`](collections.blood) | One test per std data structure, and when a method changes a Vec in place vs returns a new one |

## Quick reference

**Java to Blood**

| Java | Blood |
|---|---|
| `Optional<T>` | `Option<T>`: `.Some(v)` or `.None` |
| `opt.isPresent()` / `isEmpty()` | `o.is_some()` / `o.is_none()` |
| `opt.map(f).orElse(x)` | `o.map { move v => ... } ?? x` |
| `opt.flatMap(f)` | `o.and_then { move v => ... }` |
| `list.stream().filter(f).map(g).toList()` | `v.filter { x => ... }.map { x => ... }` (eager, no lazy stream) |
| `reduce(0, f)` | `v.fold(0) { acc, x => ... }` |
| `findFirst()` | `v.find { x => ... }` gives an `Option` |
| `Collectors.joining(", ")` | `std.text.join(v, ", ")` |

**Data structures**

| You want | Use |
|---|---|
| list / stack | `Vec<T>` (`push`, `pop`) |
| queue / deque | `std.VecDeque<T>` (`push_back`, `pop_front`, ...) |
| hash map / set | `Map<K,V>`, `Set<T>` |
| sorted map / set | `std.BTreeMap`, `std.BTreeSet` |
| priority queue | `std.BinaryHeap<T>` (biggest first) |
| fixed array | `[T; N]` |

There is no LinkedList, Stack or Queue type.

**In place or new?** Read the signature (`blood show --sig std.Vec.sort`). A `mut v`
parameter changes the Vec in place (`sort`, `sort_by_key`, `reverse`, `push`, `pop`,
`clear`). A plain `v` only reads it and returns a new value (`filter`, `map`, `fold`,
`find`, ...). Want a sorted copy? `let s = v.clone()` then `s.sort()`.
