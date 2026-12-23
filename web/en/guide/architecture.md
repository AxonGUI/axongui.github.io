# Architecture and message flow

One page to explain where a call starts, what it goes through, and where it ends.

## There is exactly one channel

```text [message flow]
web page (Vue / HTML)                      host process
+-------------------------+                +-------------------------+
| await Axon.Xxx.method() |                | Xxx.method(...)         |
| Axon.Calc.value = 42    |--AxonJSCall--> | setVar / getVar         |
| AxonEvent.on("msg", fn) |                | host → JS call          |
| AxonStore.get("k")      |<--AxonPYCall-- | AxonEvent               |
+-------------------------+                +-------------------------+
             \                                          /
              +---- host transport (implemented by the host) ----+
                      args are JSON
```

The left side is a web page (Vue, React, or plain hand-written HTML); the right side is the host process.
Both live inside the same host window. The two routes point in opposite directions:
`AxonJSCall` goes from the page to the host, `AxonPYCall` goes from the host to the page. Both ride on the
host transport (each host's implementation is listed in the [host capability matrix](/en/guide/hosts)).
Arguments and return values are JSON, and all four hosts expose the same message semantics.

| Channel | Direction | Used for |
| --- | --- | --- |
| `AxonJSCallHandler` | JS → host | calling methods, reading/writing properties, events, Store writes |
| `AxonPYCall` | host → JS | calls in the other direction, host-dispatched events, Store pushes |

Both are **request/response**: every message carries a `call_id`, and the other side replies with that
id. That is why either side can `await`.

## What happens during one JS → host call

```js [app.js]
await Axon.DemoController.add(2, 3);
```

1. `Axon.DemoController.add(2, 3)` creates a `call_id` and registers the callbacks under it.
2. It sends `{call_id, web_name, controller_id: "DemoController", prop: "add", args: [2, 3]}` through `AxonJSCallHandler`.
3. The host finds the window by `web_name`, then the controller instance by `controller_id`, then the `add` method.
4. The host dispatches the method according to its execution model and gets the return value (see below).
5. The result travels back over `AxonPYCall`, tagged with the same `call_id`.
6. JS looks up the callback by `call_id`, resolves the Promise — `await` yields `5`.

Exceptions follow the same path: the host sends the error back, the JS Promise rejects, and `try/catch`
receives the host's error message.

## Thread model

Methods run off the UI thread, so they do not freeze the window — but be careful with shared state.

<HostTabs>
<template #pyside6>

| How the host method is written | Where it runs |
| --- | --- |
| `def method(self)` | worker pool (default `CPU count + 4` threads) |
| `async def method(self)` | a dedicated asyncio event loop |
| `fn` passed to `AxonMagicGUI.run(fn)` | the Qt main thread |

When you need to touch Qt widgets (dialogs, window changes, any QWidget), use `AxonMagicGUI` — see [Magic window](/en/examples/magicgui).

</template>
<template #pywebview>

| How the host method is written | Where it runs |
| --- | --- |
| `def method(self)` | worker pool (default `CPU count + 4` threads) |
| `async def method(self)` | a dedicated asyncio event loop |

Window operations go through the host's window API; there is no Qt main thread.

</template>
<template #tauri>

In the Rust host each request runs on its own worker thread and does not occupy the host main thread.

</template>
<template #mygo>

In the Go host each request runs on its own goroutine and does not occupy the host main thread; use `mygo.RunOnMain` when you need the UI main thread.

</template>
</HostTabs>

## How properties, events and Store travel

| Usage | Route | Has a return value |
| --- | --- | --- |
| `Axon.Xxx.method(...)` | JS → host call | yes, via `await` |
| `await Axon.Xxx.prop` | JS → host property read | yes |
| `Axon.Xxx.prop = v` | JS → host property write | no reply awaited |
| Host-dispatched event | host → JS event | no |
| `AxonEvent.dispatchPYEvent(...)` | JS → host event | no |
| `store.set(...)` | both directions | no |
| Host-side call to JS | host → JS call | yes, via the API for your language tab |

## Startup order

Right after the page loads the channel does not exist yet, so:

1. The host creates the window, registers the channel objects first, then loads the page:

<HostTabs>
<template #pyside6>

```python
win = AxonGUI("main", url)
```

</template>
<template #pywebview>

```python
host.open_window("main", url)
```

</template>
<template #tauri>

```rust
tauri::Builder::default()
    .setup(|app| { /* create the main window and load the page */ Ok(()) })
```

</template>
<template #mygo>

```go
host.OpenWindow("main", mygo.WindowOptions{URL: axonmygo.DefaultPage(), Width: 900, Height: 600})
```

</template>
</HostTabs>
2. The page runs `await AxonInit()`, the host transport connects, and it receives `{connected: true}`.
3. JS tells the host "I am ready"; only then does the host dispatch the `loadFinished` event.
4. From that point the two sides can call each other freely.

That is also why the `loadFinished` event is never lost: it is dispatched after JS checks in. With no
host backend, `AxonInit()` returns `{connected: false, reason: "no-qt-transport"}` and the page can
degrade into a plain website — see [Dual mode](/en/projects/dual-mode).

## Multiple windows

- A window has one window name, unique inside the process (see the open-window API for each host in [Cross-window calls](/en/examples/multi-window)).
- A controller is registered under a window name (`@AxonController("MainView")`) and is only reachable
  from that window; omit the name to expose it to every window.
- `AxonStore` and `AxonEvent` are process-wide and work across windows. To reach every window at once,
  broadcast from the host or use `AxonCross.broadcast` in JS — see [Broadcast](/en/examples/broadcast).
