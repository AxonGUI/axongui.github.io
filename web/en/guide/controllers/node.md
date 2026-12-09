# Node controller

The controller SDK is its own npm package, `axon-controller` (optional; neither the host nor
the frontend depends on it):

```bash
npm install axon-controller
```

It is only the **protocol-side runtime**. The target machine either needs `node`, or you build
an [SEA](#single-file-executable-sea) binary that carries its own runtime.

## Write it

```js
// echo.mjs
import { serve } from "axon-controller";

class Echo {
  constructor() { this._total = 0; }
  add(a, b) { return a + b; }
  get total() { return this._total; }
  set total(v) { this._total = v; }
}

serve(new Echo());
```

- `serve()` registers methods as callable properties and getters/setters as readable/writable
  properties; `async`, `this` binding and thrown errors all go back over the protocol.
- The controller instance is resident: state survives between calls (`_total` keeps counting)
  and resets only when the process restarts.
- Reading a missing property or assigning to a method name fails explicitly
  (the error `type` is always `AxonInvokeError`, e.g. `property_not_found: name`); getters are classified without being invoked.
- A return value that cannot be JSON-encoded (BigInt, circular) becomes an `AxonEncodeError`
  instead of crashing the process.
- Every incoming line starts its own handler, so calls may run concurrently; guard shared state
  yourself.
- Several controllers share one process: `serve(new Echo(), new Math())` or `serve([echo, math])`.
  They share a lifetime — when the process exits, all of them drop.
- For a single controller, `serve(controller, { name: "Shop" })` renames it; with several
  controllers the class name is used.

## Register and call

```python
from axon import AxonController, RemoteController

# the name must match what the controller reports ("Echo" here)
AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]))
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

The second argument of `RemoteController` is the **command**: during development it borrows
`node` to run the `.mjs`; in production point it at the compiled binary (next section) and the
user's machine no longer needs Node. When kwargs are needed, use the packed `add(args, kwargs)`
form — the same as in-process Python controllers. `cwd`, `env`, `timeout` and `auto_restart` are
covered in the [overview](/en/guide/remote-controllers#three-steps).

## Single-file executable (SEA)

Bundle the controller and the Node runtime into one executable, the equivalent of `go build`:

```bash
node node_modules/axon-controller/build-sea.mjs --entry echo.mjs --out dist/sea/echo
```

The artifact (~120 MB with Node 24) needs no `node` on the target machine; register it directly:

```python
AxonController.register(RemoteController("Echo", "/opt/app/bin/echo", []))
```

One binary, several controllers:

```bash
node node_modules/axon-controller/build-sea.mjs --entry multi.mjs --out dist/sea/multi
```

```python
AxonController.register(RemoteControllers("/opt/app/bin/multi", []))
# or during development: RemoteControllers("node", ["multi.mjs"])
```

Notes:

- The build machine needs esbuild and postject (`build-sea.mjs` finds a local esbuild and runs
  postject via `npx`; for offline builds use `--postject-bin`).
- The artifact's platform is the build machine's platform — **no cross-compilation**. Build on
  Windows for a Windows artifact.
- Injection invalidates the macOS signature; the script ad-hoc signs the result. Shipping it
  officially still needs a certificate and notarization.
- When you ship the binary with a desktop client, register an absolute path built from the
  executable's directory (see [the overview](/en/guide/remote-controllers#shipping-inside-a-desktop-client)).

## Conformance suite

```bash
npx axon-conformance node echo.mjs
AXON_CONFORMANCE_MULTI="node multi.mjs" npx axon-conformance node echo.mjs   # 19 checks
npx axon-conformance ./dist/sea/echo                                         # also works on the bundle
```

`axon-conformance` ships with `axon-controller`; without a local install use
`npx -p axon-controller axon-conformance …`. The suite does not need Qt; passing it means the
protocol is wired up.

## Troubleshooting

- Startup timeout: run `node echo.mjs` by hand and make sure the first line is `hello`.
- `FileNotFoundError: 'node'`: the command is not on PATH; ship the SEA binary in production.
- Log to stderr; `console.log` corrupts the protocol frame.
