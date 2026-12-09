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

- Exported methods/fields are registered automatically, with the first letter lowercased
  (`Add` → `add`, `Total` → `total`).
- Use `axon:"name"` on a field to override its registered name.
- A method returning `error` becomes an exception in the frontend; a custom error type can
  implement `AxonType() string` to set the type name.
- The controller instance is resident: state survives between calls; it resets when the process
  restarts.
- Every incoming line starts a goroutine, so calls may run concurrently; guard shared state
  yourself.
- `axon.Run` is the old entry point kept as an alias; new code should use `axon.Serve`.

Several controllers in one process:

```go
func main() { axon.Serve(&Echo{}, &Math{}) }
```

Names come from the type names (`Echo`, `Math`); `Options.Name` no longer applies. Controllers
in the same process share a lifetime.

## Register and call

During development, `go run` is the quickest:

```python
from axon import AxonController, RemoteController

# the name must match what the controller reports (the type name "Echo")
AxonController.register(RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]))
```

In production, build first and point at the binary — no Go toolchain on the user's machine, and
startup is faster:

```bash
go build -o echo ./echo
```

```python
AxonController.register(RemoteController("Echo", "./echo", []))
```

For several controllers in one process (`axon.Serve(&Echo{}, &Math{})`) use
`RemoteControllers`; names come from the hello map. During development, `go run` works exactly
like a compiled binary:

```python
from axon import AxonController, RemoteControllers

# development: the first go run compiles, so leave some headroom in timeout
AxonController.register(
    RemoteControllers("go", ["-C", "/repo/sdk/go", "run", "./multi"], timeout=60)
)

# production: a compiled binary
AxonController.register(RemoteControllers("./multi", []))
```

Controllers in one process share a lifetime; the frontend calls them exactly like a single
controller: `await Axon.Math.mul(3, 4)`.

The second argument of `RemoteController` is the **executable itself**; `"go"` is just the
toolchain borrowed during development. Relative paths resolve against the host's working
directory, so prefer absolute paths or pass `cwd=`:

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## Conformance suite

```bash
# during development (through the toolchain)
AXON_CONFORMANCE_PROFILE=go npx axon-conformance go -C sdk/go run ./echo

# compiled binary (no arguments)
go build -o ./echo ./echo
AXON_CONFORMANCE_PROFILE=go npx axon-conformance ./echo

# several controllers
AXON_CONFORMANCE_MULTI="go -C sdk/go run ./multi" \
  AXON_CONFORMANCE_PROFILE=go npx axon-conformance go -C sdk/go run ./echo
```

`npx axon-conformance` comes from the `axon-controller` package (`npm i -D axon-controller`).
`AXON_CONFORMANCE_PROFILE=go` relaxes exactly one check (Go panic stacks carry no JS function
names); the other 14 are identical to Node.

## Troubleshooting

- Startup timeout: run `go -C sdk/go run ./echo` by hand and make sure the first line is
  `hello`; the first compile is slow, so raise `timeout` or use a compiled binary.
- Log to `os.Stderr`; `fmt.Println` corrupts the protocol frame.
- Name mismatch: the frontend sees `Axon.<type name>`; the first argument to
  `RemoteController` must match it.
