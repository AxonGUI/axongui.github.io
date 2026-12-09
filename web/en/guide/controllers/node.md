# Node controller

The `axon-gui` npm package ships the controller runtime, so no extra npm packages are needed — but the user's machine still needs a `node` binary (the host spawns a child process; it does not embed V8).

## Write it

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

`serve()` registers the instance's methods as callable properties and the remaining fields as
read/write properties. `async` methods, `this` binding and thrown exceptions are all carried
back to the frontend by the protocol.

## Register and call

```python
AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]), id="Echo")
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## Conformance suite

```bash
node node_modules/axon-gui/sdk/node/conformance.mjs node echo.mjs
```

14 assertions, no Qt involved; green means the protocol is wired correctly.

## Troubleshooting

- Startup timeout: run `node echo.mjs` by hand and make sure the first line is a `hello` JSON object.
- Log with `console.error` (stderr); `console.log` breaks the frame protocol.
