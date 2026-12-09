# Controllers in other languages (out of process)

Controllers do not have to live in the Python process. Write an ordinary child process in
Node, Go, C# or Rust, register it, and the frontend call site does not change at all:

```js
await Axon.Echo.add(1, 2);        // same semantics as an in-process Python controller
Axon.Echo.total = 9;              // write a property
await Axon.Echo.total;            // read a property
```

## Three steps

### 1. Write the controller

#### Node

```js
// echo.mjs
import { serve } from "axon-gui/controller";

class Echo {
  constructor() { this.total = 0; }
  add(a, b) { return a + b; }
  get_total() { return this.total; }
}

serve(new Echo(), { name: "Echo" });
```

#### Go

```go
package main

import axon "github.com/AxonGUI/Axon/sdk/go"

type Echo struct{ Total float64 `axon:"total"` }

func (e *Echo) Add(a, b float64) float64 { return a + b }
func (e *Echo) Get_total() float64       { return e.Total }

func main() { axon.Serve(&Echo{}) }
```

Exported methods and fields are registered automatically with the first letter
lowercased (`Add` → `add`, `Total` → `total`); tag a field with `axon:"name"` to
rename it; a method returning `error` surfaces as an exception in the frontend.

Go's `axon.Serve()` is the same name and meaning as Node's `serve()`: put the controller on
stdio. `axon.Run` is the old v0.1.0 name, kept as a deprecated alias.

`serve()` registers the instance's methods as callable properties and the remaining fields as
read/write properties. `async` methods, `this` binding and thrown exceptions are all carried
back to the frontend by the protocol.


### 2. Register it

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "node", ["echo.mjs"]),
    id="Echo",
)
```

Registration does not start the process: it is spawned on the first call and reused
afterwards. If it exits unexpectedly, the next call starts it again.

### 3. Call it

Nothing differs from an in-process controller — the three lines above are the whole story.

## Semantics

| Frontend | Child process |
| --- | --- |
| `Axon.Echo.add(1, 2)` | `add(1, 2)` |
| `Axon.Echo.add([1, 2])` / when kwargs are needed | `add(args, kwargs)` packed form |
| `await Axon.Echo.total` | property read `total` |
| `Axon.Echo.total = 9` | property write `total` |
| controller throws | `AxonRemoteError`, one-line `message`, remote traceback in `detail` |
| exceeds `timeout` (10s default) | `AxonTimeoutError`, process kept |
| child process exits | in-flight calls fail; the next call restarts it |

Property reads go through the async channel, so the Qt main thread never waits for a round trip.

## Protocol

The wire format has a single source of truth: `spec/controller-v1.md`. One JSON object per line
over stdio; the controller first sends `hello` (protocol version plus a methods/properties
self-description), then answers `call` / `get` / `set` with `ok` / `error`.

Two easy mistakes:

- **stdout carries the protocol only** — log to stderr. One log line on stdout is a corrupt frame.
- The protocol version is independent of the package version. The host only accepts controllers
  with the same major version and reports both versions when they differ.

## Limits (v1)

- Only "Python host + external controller". Letting another language own the window (replacing
  PySide6) is out of scope for this version.
- Every property read/write is a round trip; for hot small properties prefer one method call.
- Events (`AxonEvent`) are Python-side publishing only for now; subscribing from an external
  controller comes later.

## Troubleshooting

- Startup timeout: run the command by hand and make sure the first line is `hello`.
- Version mismatch: the error carries both versions; upgrade either the SDK or the host.
- To check the wire format: `node node_modules/axon-gui/sdk/node/conformance.mjs node echo.mjs`.
  The suite does not need Qt; an SDK in any language that passes it counts as wired up.
