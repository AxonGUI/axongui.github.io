# Go controller

Module: `github.com/AxonGUI/Axon/sdk/go`.

## Write it

```go
package main

import axon "github.com/AxonGUI/Axon/sdk/go"

type Echo struct{ Total float64 `axon:"total"` }

func (e *Echo) Add(a, b float64) float64 { return a + b }
func (e *Echo) Get_total() float64       { return e.Total }

func main() { axon.Serve(&Echo{}) }
```

- Exported methods and fields are registered automatically with the first letter lowercased
  (`Add` → `add`, `Total` → `total`).
- Tag a field with `axon:"name"` to rename it.
- A method returning `error` surfaces as an exception in the frontend; implement
  `AxonType() string` to name the error type.

`axon.Serve()` is the same name and meaning as Node's `serve()`: put the controller on stdio.
`axon.Run` is the old v0.1.0 name and stays only as a deprecated alias.

## Register and call

During development, `go run` is the least friction:

```python
AxonController.register(
    RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]),
    id="Echo",
)
```

For production, compile first and point the registration at the binary — the user's machine then
needs no Go toolchain, and startup is faster:

```bash
go build -o echo ./echo
```

```python
AxonController.register(
    RemoteController("Echo", "./echo", []),
    id="Echo",
)
```

The second argument of `RemoteController` **is the executable itself**; `"node"` / `"go"` are just
the interpreter and toolchain borrowed during development. Relative paths resolve against the host
process's working directory — prefer an absolute path, or pass `cwd=`.

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## Conformance suite

```bash
# during development (toolchain)
AXON_CONFORMANCE_PROFILE=go node node_modules/axon-gui/sdk/node/conformance.mjs go -C sdk/go run ./echo

# compiled binary, zero args (supported since 5.8.10)
AXON_CONFORMANCE_PROFILE=go node node_modules/axon-gui/sdk/node/conformance.mjs ./echo
```

`AXON_CONFORMANCE_PROFILE=go` only relaxes the traceback assertion (Go panic stacks do not carry
JS function names); the other 13 assertions are identical to Node.

## Troubleshooting

- Startup timeout: run `go -C sdk/go run ./echo` by hand and make sure the first line is `hello`.
- Log with `os.Stderr`; `fmt.Println` breaks the frame protocol.
