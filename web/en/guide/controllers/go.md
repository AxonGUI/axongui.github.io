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

For production, do not ship `go run`: `go build -o echo ./echo` and point the registration at the
binary (`RemoteController("Echo", "./echo", [])`) — the user's machine then needs no Go toolchain,
and startup is faster.

## Register and call

```python
AxonController.register(
    RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]),
    id="Echo",
)
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## Conformance suite

```bash
AXON_CONFORMANCE_PROFILE=go node node_modules/axon-gui/sdk/node/conformance.mjs go -C sdk/go run ./echo
```

`AXON_CONFORMANCE_PROFILE=go` only relaxes the traceback assertion (Go panic stacks do not carry
JS function names); the other 13 assertions are identical to Node.

## Troubleshooting

- Startup timeout: run `go -C sdk/go run ./echo` by hand and make sure the first line is `hello`.
- Log with `os.Stderr`; `fmt.Println` breaks the frame protocol.
