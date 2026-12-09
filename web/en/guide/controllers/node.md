# Node controller

The controller SDK is a separate npm package, `axon-controller` (optional — neither the host nor
the frontend depends on it):

```bash
npm install axon-controller
```

It is only the **protocol-side runtime**. The target machine either has `node`, or you use
[SEA](#single-file-executable-sea) below to bake the runtime into the binary.

## Write it

```js
// echo.mjs
import { serve } from "axon-controller";

class Echo {
  constructor() { this.total = 0; }
  add(a, b) { return a + b; }
  get total() { return this._total ?? 0; }
  set total(v) { this._total = v; }
}

serve(new Echo());
```

- `serve()` registers methods as callable properties and getters/setters as read/write
  properties. `async`, `this` binding and thrown exceptions are carried back to the frontend.
- One process can host several controllers: `serve(new Echo(), new Math())` or
  `serve([echo, math])` (protocol v2, needs `axon-gui >= 5.8.11`). Controllers in one process
  **share their fate** — when the process dies, all of them go.
- With a single controller, `serve(controller, { name: "Shop" })` renames it; with several,
  the class name is used.

## Register and call

```python
from axon import AxonController, RemoteController

AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]))
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

The second argument is the **command**: during development you borrow `node`; in production you
point it at a compiled binary (next section) and the machine no longer needs Node.

## Single-file executable (SEA)

Bundle the controller and the Node runtime into one executable — the same shape as `go build`:

```bash
node node_modules/axon-controller/build-sea.mjs --entry echo.mjs --out dist/sea/echo
```

The artifact (~120 MB, Node 24) needs no `node` on the target machine; register it as a plain
command:

```python
AxonController.register(RemoteController("Echo", "/opt/app/bin/echo", []))
```

Several controllers in one binary (protocol v2):

```bash
node node_modules/axon-controller/build-sea.mjs --entry multi.mjs --out dist/sea/multi
```

```python
AxonController.register(RemoteControllers("/opt/app/bin/multi", []))
```

Notes:

- The build machine needs esbuild and postject (`build-sea.mjs` finds a local esbuild and pulls
  postject through `npx`; use `--postject-bin` when offline).
- The artifact runs on the build platform only — **no cross-compilation**; build Windows
  artifacts on Windows.
- Injection invalidates the macOS signature; the script re-signs ad-hoc. Shipping to end users
  still needs a developer certificate and notarization.

## Conformance suite

```bash
npx axon-conformance node echo.mjs
AXON_CONFORMANCE_MULTI="node multi.mjs" npx axon-conformance node echo.mjs   # 19 assertions
npx axon-conformance ./dist/sea/echo                                        # also works on the SEA artifact
```

`axon-conformance` ships with `axon-controller`; without a local install use
`npx -p axon-controller axon-conformance …`.

## Troubleshooting

- Startup timeout: run the command by hand and make sure the first line is a `hello` JSON object.
- Log with `console.error` (stderr); `console.log` breaks the frame protocol.
