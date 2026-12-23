# Web-side API (JavaScript)

Importing (with a bundler):

```js
import {
  Axon, AxonInit, isAxonReady, isAxonConnected,
  AxonCall, AxonChannels, initChannels,
  AxonController, AxonEvent, AxonStore,
} from "axon-gui";
```

Without a bundler use the UMD build; the global is `axon`:

```html
<script src="./node_modules/axon-gui/dist/axon.umd.cjs"></script>
<script>const { Axon, AxonInit } = window.axon;</script>
```

## Initialisation

### `AxonInit()`

Signature: `AxonInit(): Promise<IAxonInitResult>`. Connects QWebChannel and initialises the subsystems. **Call it once per page**; repeated calls reuse the
same connection.

```js
const status = await AxonInit();
// { mode, connected, ready, reason?, objects, error? }
```

With no host backend (a plain browser page, e.g. opening the Vite dev URL directly) it does not throw; it
returns `{connected: false, ready: false, reason: "no-qt-transport"}`. The `reason` string is a historical
name shared by all four hosts.

### Hover for types

The snippet below is real code: hover over any identifier (`status`, `mode`, `AxonInit`…) to see the
type looked up from `axon-gui`'s type definitions.

```ts twoslash
import { AxonInit } from "axon-gui";

async function boot() {
  const status = await AxonInit();
  return status.mode;
}
```

### `isAxonReady()`

Signature: `isAxonReady(): boolean`. Synchronous check for "connected and all three channel objects present". Useful for conditionals after
initialisation.

### `isAxonConnected()`

Signature: `isAxonConnected(): boolean`. Synchronous check for whether the channel is connected.

### `initChannels()`

Signature: `initChannels(): Promise<IAxonChannelStatus>`. Builds the channel only, without initialising the subsystems. Rarely needed directly.

## Types: dynamic parts are `any`, static parts are real types

The controller and method names behind `Axon` and `AxonCross.web()` are only known at runtime, so both are
**typed as `any`** — forcing them into an index signature would only make projects with
`noPropertyAccessFromIndexSignature` / `noUncheckedIndexedAccess` fail to compile.

When you want static types, write an interface and assert:

```ts
interface CalcApi {
  add(a: number, b: number): Promise<number>;
}
const calc = Axon.Calc as CalcApi;
const sum: number = await calc.add(2, 3);   // completion and checking
```

The rest of the API (`AxonStore`, `AxonEvent`, `AxonCall`, `AxonCross.call/broadcast`, `AxonInit`) has
real types, and lets you specify the return value:

```ts
const sum = await AxonCall.call<number>({ controller_id: "Calc", func: "add", args: [2, 3] });
const title = await AxonCall.getVar<string>({ controller_id: "Calc", var_name: "title" });
```

> The package itself passes `strict` and ships a "consumer type test" (both bundler and node16
> resolution, with every strict option on) to catch regressions.

## Convention: always `await`

Every call returns a `Promise`, and the examples always use `await` — it pairs naturally with
`try/catch` and avoids "forgot to return so the caller got undefined":

```js
try {
  const sum = await Axon.DemoController.add(2, 3);
} catch (err) {
  console.error(err);          // host exceptions and timeouts both land here
}
```

`.then()` is fully equivalent (it is the same `Promise`); use it only where you **must** stay inside a
non-async callback:

```js
// e.g. a third-party callback that does not accept async functions
button.addEventListener("click", () => {
  Axon.DemoController.add(2, 3).then((sum) => console.log(sum));
});
```

One rule: if you can write `await`, write `await`.

## `Axon` — calling host controllers

`Axon` is a proxy: `Axon.controllerName.methodName` is one call.

```js
// positional arguments
await Axon.Calc.add(2, 3);

// packed form: [args, kwargs, timeoutMs]
await Axon.Calc.with_kwargs([1], { b: 2 });
await Axon.Calc.slow([1500], {}, 300);      // 300ms timeout

// read a property (one round trip, must be awaited)
const n = await Axon.Calc.counter;

// write a property (send and forget)
Axon.Calc.counter = 42;
```

| Form | Meaning |
| --- | --- |
| `Axon.Ctl.fn(...)` | positional arguments become `args`, returns a `Promise` |
| `Axon.Ctl.fn([args], kwargs?, timeoutMs?)` | packed form, when the first argument is an array |
| `await Axon.Ctl.prop` | read a property (`getVar`) |
| `Axon.Ctl.prop = v` | write a property (`setVar`), no waiting |

### The controller object itself can be awaited (since 5.8.3)

`Axon.<controller>` can be awaited directly:

```js
const calc = await Axon.Calc;      // resolves to the controller proxy
await calc.add(2, 3);              // keep calling methods
```

Before 5.8.3 this threw `Property then of Controller Calc … not found`: the proxy returned a function with a
`then` hook for every property, so promise resolution treated the controller as a thenable and called it.
The controller-level (and root `Axon`) proxy now returns `undefined` for `then` and `Symbol` — a non-callable
`then` means "not a thenable", so `await` resolves to the proxy itself.

The only cost: **a controller or property literally named `then` is unreachable from JS** (`Axon.then` is
`undefined`). Property semantics are unchanged: `await Axon.Ctl.prop` still goes through `getVar`.

On timeout the promise rejects with a message like `Timeout Error, py not return in 300ms`. The host-side
call itself keeps running.

## `AxonCall` — low-level calls

Use it when you need manual control (the framework uses it internally too).

```js
await AxonCall.call({ controller_id: "Calc", func: "add", args: [2, 3], kwargs: {}, timeout: 3000 });
await AxonCall.setVar({ controller_id: "Calc", var_name: "counter", value: 42 });
const v = await AxonCall.getVar({ controller_id: "Calc", var_name: "counter" });
await AxonCall.crossCall({ web_name: "MainView", controller_id: "Calc", func: "add", args: [1, 2] });
```

`AxonCall.init()` wires up the host callback receiver; `AxonInit()` has already done that.

## Hover for return types

The same works for the low-level `AxonCall.call<T>()`: the type argument decides the type after `await`.

```ts twoslash
import { AxonCall } from "axon-gui";

async function call() {
  const sum = await AxonCall.call<number>({ controller_id: "DemoController", func: "add", args: [2, 3] });
  return sum.toFixed(1);
}
```

## `AxonController` — letting the host call JS

```js
import { AxonController } from "axon-gui";

// 1) register an object directly (recommended, clearest)
AxonController.register("DocsJS", {
  value: 7,
  mirror(payload) { return { mirrored: payload }; },
  async sleepEcho(payload, ms = 300) { /* ... */ },
});

// 2) decorator form; the controller name defaults to the class name
@AxonController()
class DocsJS { ... }
```

| Method | Meaning |
| --- | --- |
| `AxonController.register(id, object)` | register an object |
| `AxonController.unregister(id)` | unregister |
| `AxonController.get(id)` | fetch a registered object, throws when missing |

## `AxonEvent` — events

```js
AxonEvent.addListener("demo:event", handler);
AxonEvent.addListener("loadFinished", handler, { once: true });
AxonEvent.removeListener("demo:event", handler);
AxonEvent.removeAllListeners("demo:event");

// dispatch locally (listeners on this page run)
AxonEvent.dispatchEvent("demo:event", 1, 2);

// send to the host
AxonEvent.dispatchPYEvent({ type: "demo:pong", args: [1, 2, 3] });
```

`on` / `off` are aliases of `addListener` / `removeListener`.

Built-in events (dispatched by the host window; see the [host capability matrix](/en/guide/hosts) for
which host supports which): `loadFinished`, `contextMenu`, `dragEnter`, `dragMove`, `drop`, `dragLeave`,
`hide`, `show`.

When the channel drops **mid-flight** (window closed, page navigating away), pending promises reject with
`AxonChannelLostError` (`CHANNEL_LOST`) and `AxonChannelStatus.reason` becomes `"page-unloaded"`.
Previously those promises stayed pending forever: `await` on them neither resolved nor reached `catch`.

## Errors

Everything thrown across the bridge is an `Error` subclass with a stable `code`, so you never match on message text:

| Class | `code` | When |
| --- | --- | --- |
| `AxonTimeoutError` | `TIMEOUT` | `timeout` expired before the host answered |
| `AxonNotConnectedError` | `NOT_CONNECTED` | a call was made before the channel was up |
| `AxonChannelLostError` | `CHANNEL_LOST` | the channel dropped mid-flight (page unloaded / renderer exited) |
| `AxonRemoteError` | `REMOTE` | the host raised; the message is carried over |
| `AxonError` | `AXON` | base class of the three |

```js
try {
  await Axon.Greeter.greet("Axon", { timeout: 300 });
} catch (e) {
  if (e instanceof AxonTimeoutError) console.warn("too slow", e.code);
  else if (e instanceof AxonRemoteError) console.error("host raised:", e.message);
  else throw e;
}
```

All are exported from `axon-gui`. For the host-side error types by language, see the [host-side API](/en/api/python#errors):

<LangTabs>
<template #python>

`AxonError / AxonTimeoutError / AxonNotConnectedError / AxonChannelLostError / JSRuntimeError`.

</template>
<template #rust>

Failures are `Result<T, InvokeError>` / `Result<T, String>`.

</template>
<template #go>

Failures are returned as `error` (an error thrown on the JS side keeps its original text; a timeout reads `前端 X.Y 在 Nms 内没有回包`).

</template>
</LangTabs>

`AxonTimeoutError` also extends the builtin `TimeoutError`.

## `AxonStore` — cross-process key/value

```js
const store = new AxonStore("docs-store");     // same name, same store

store.set("k", 1);                             // write, and push to the host
store.get("k");                                // read the local cache (sync, already the value)
store.get<number>("k");                        // typed read: the value is a number
await store.get("k");                          // await works too (the value is not thenable; it resolves directly)
store.prop("k").get();                         // use prop() when you need the property object
store.prop("k").set(2);                        // same as store.set("k", 2)

store.release();                               // unregister this store
```

| Member | Meaning |
| --- | --- |
| `new AxonStore(id)` | same name reuses the instance; notifies the host to create its counterpart |
| `get(name)` | read the **value** (sync, same meaning as Python's host-side `store.get`) |
| `prop(name)` | get the `AxonStoreProperty` object (reading and writing through it) |
| `set(name, value)` | write and synchronise |
| `setFromPeer(name, value)` | apply a peer write (framework internal) |
| `AxonStore.shared` | the global shared store, created by `AxonInit()` |

`AxonStoreProperty` has `get()` / `set(value)` / `setFromPeer(value)` / `.value`.

## `AxonCross` — cross-window

Cross-window calls, broadcasts and events all go through here (see [cross-window](/en/examples/multi-window)).

```js
import { AxonCross } from "axon-gui";

await AxonCross.windows();                                  // ["main", "charts"]
await AxonCross.has("charts");                              // true
await AxonCross.web("charts").Charts.reload("600s");        // call one window by name
await AxonCross.call({ web: "charts", controller: "Charts", func: "reload", args: ["600s"] });
await AxonCross.broadcast({ controller: "Toasts", func: "show", args: ["saved"] });
await AxonCross.emit("theme:changed", "dark");              // event: all windows
await AxonCross.emitTo("charts", "theme:changed", "dark");  // event: one window
```

| Member | Meaning |
| --- | --- |
| `windows()` | names of the open windows |
| `has(web)` | whether that window is still open |
| `web(name)` | an `Axon`-like proxy: `AxonCross.web("b").Ctl.fn(...)` |
| `call({web, controller, func, args, kwargs, timeout})` | call a JS method in another window |
| `broadcast({controller, func, args, kwargs, timeout, exclude})` | hit every window, returns `{web, ok, value?, error?}[]` |
| `emit(type, ...args)` | send an event to all windows |
| `emitTo(web, type, ...args)` | send an event to one window |

`timeout` is in milliseconds; an exception in the target window becomes a rejected Promise.

A not-ready target window (listed by `windows()`, but its page has not finished `AxonInit()`):
`call` / `web()` / `emitTo` reject immediately — on the JS side as `AxonRemoteError` whose `message`
starts with ``AxonWindowNotReadyError: 窗口 `charts` 还没有就绪（页面还没有完成 AxonInit）`` — without waiting for
the timeout; `broadcast` returns `{web, ok: false, error: "AxonWindowNotReadyError: …"}` for that window while
the ready windows succeed; `emit` skips not-ready windows and `{ count }` does not include them. Calling a
window that does not exist or has closed rejects immediately (`AxonRemoteError`, `message` starting with
``AxonNotConnectedError: web `charts` not found``). All four hosts behave the same.

## Types

```ts
interface IAxonInitResult {
  mode: "app" | "web";
  connected: boolean;
  ready: boolean;
  reason?: "no-qt-transport" | "retry-exhausted";
  objects: string[];
  error?: string;
}

interface IAxonChannelStatus {
  connected: boolean;
  reason?: "no-qt-transport" | "retry-exhausted";
  objects: string[];
  error?: string;
}
```
