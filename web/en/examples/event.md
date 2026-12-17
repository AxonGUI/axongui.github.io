# Events: both directions

<span class="channel-tag">both directions</span>

Calls return values; events do not. They suit "just tell me something happened": a button was clicked,
progress moved, the window finished loading.

An event name is any string and the payload is a JSON array. The two directions use two different
APIs — **write them separately, never mixed**:

| Direction | Sender | Receiver |
| --- | --- | --- |
| JS → host | `AxonEvent.dispatchPYEvent({ type, args })` | Python: `AxonEvent.add_listener(type, fn)` (no public Rust subscription API — see below) |
| host → JS | Python: `AxonEvent.dispatch_js_event(web, type, args)`; Rust: `js::call("AxonEvent", "dispatchEvent", …)` | `AxonEvent.addListener(type, fn)` |

Window broadcast (`AxonCross.emit`) is also host → JS; see
[cross-window interaction](/en/examples/multi-window). Host-side code has **Python** and **Rust**
tabs; the web-side code is the same for all three hosts.

## Direction 1: JS fires → host listens

```javascript [app.js]
import { AxonEvent } from "axon-gui";

// send only: event name + argument array
AxonEvent.dispatchPYEvent({ type: "demo:pong", args: [1, 2, 3] });   // [!code highlight]
```

<LangTabs>
<template #python>

```python [controller.py]
import threading

from axon import AxonController, AxonEvent

@AxonController("MainView")
class DemoController:
    def __init__(self) -> None:
        self.pong_log: list[list] = []
        self._lock = threading.Lock()

        # receive only: the name must match exactly what JS sent
        AxonEvent.add_listener("demo:pong", self._on_pong)           // [!code highlight]

    def _on_pong(self, *args) -> None:
        with self._lock:
            self.pong_log.append(list(args))
```

</template>
<template #rust>

The Tauri host does not expose a user-side subscription for `AxonEvent.dispatchPYEvent`: its built-in
`AxonEvent` controller is only the test bus (it records the `dispatch_event` calls it receives), and
the Rust SDK has no `add_listener` counterpart. For JS → host events use a Python host; on Tauri,
flip the direction and call a Rust controller method from JS instead
(`await Axon.Greeter.onPong(1, 2, 3)`) — same effect, and it can return a value.

</template>
</LangTabs>

<LiveDemo id="eventJsToPy" />

Python listeners run on a worker thread — **do not do slow work inside them**; hand heavy work to a
queue or back to the main thread with `AxonMagicGUI.run`.

## Direction 2: host fires → JS listens

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonEvent

# send only: which window, event name, payload
AxonEvent.dispatch_js_event("MainView", "demo:event", ["hello from python"])   // [!code highlight]
```

`dispatch_js_event(web, type, args)` takes a list as its third argument; the list items are what the
JS listener receives.

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::js;
use serde_json::json;

// send only: window-agnostic in Rust (all windows), event name, payload
js::call("AxonEvent", "dispatchEvent", vec![json!("demo:event"), json!("hello from rust")], 5000)
    .map_err(|e| axon_controller::InvokeError::typed("JSRuntimeError", e))?;
```

`js::call("AxonEvent", "dispatchEvent", …)` reaches the JS-side `AxonEvent.dispatchEvent`, so every
`addListener` in every window gets it (Tauri has one webview per window and no `AxonCross` broadcasts).

</template>
</LangTabs>

```javascript [app.js]
import { AxonEvent } from "axon-gui";

// receive only
function onEvent(text) {
  console.log("Host says:", text);
}
AxonEvent.addListener("demo:event", onEvent);                    // [!code highlight]
```

<LiveDemo id="eventPyToJs" />

### Streaming progress with events

A single call waits until it finishes; if you want the UI to see intermediate state, push events
from the long-running method:

```python [controller.py]
def stream(self, count: int = 4) -> dict:
    for i in range(count):
        AxonEvent.dispatch_js_event(
            WEB, "demo:progress", [{"step": i + 1, "total": count}]
        )
        time.sleep(0.15)
    return {"done": count}
```

```javascript [app.js]
AxonEvent.addListener("demo:progress", ({ step, total }) => {
  bar.style.width = `${(step / total) * 100}%`;
});
```

<LiveDemo id="stream" />

## Removing listeners

Keep the function you passed to `addListener`, otherwise you cannot remove it:

```javascript [app.js]
const onProgress = (p) => render(p);
AxonEvent.addListener("demo:progress", onProgress);

// on unmount, or when it is no longer needed
AxonEvent.removeListener("demo:progress", onProgress);
```

On the Python side: `AxonEvent.remove_listener(type, fn)` and `AxonEvent.remove_all_listeners(type)`.

## Built-in host events

The window itself emits events too — the full per-host list is in the
[host capability matrix](/en/guide/hosts#events): `loadFailed`, `windowClosed`, `windowCloseRequested`,
`windowState` on all hosts; `loadFinished`, `contextMenu`, `dragEnter`, `dragMove`, `drop`,
`dragLeave`, `hide`, `show` on Qt and pywebview. They work exactly like custom events, and the
receiver is always JS:

```javascript [app.js]
AxonEvent.addListener("loadFinished", () => console.log("page loaded"));
```

`loadFinished` fires only after the page's JS has reported in, so it can never arrive before your
listener is registered — see [architecture](/en/guide/architecture#startup-order).

## Hover to see the types

`addListener()` returns an unsubscribe function; the callback receives what the sender passed.

```ts twoslash
import { AxonEvent } from "axon-gui";

const off: () => void = AxonEvent.addListener("demo:event", (text: string) => {
  console.log(text.toUpperCase());
});

off();
```

## Takeaways

- **Two directions, two APIs**: `dispatchPYEvent` is JS → host; `dispatch_js_event` / `AxonCross.emit`
  (Python) and `js::call("AxonEvent", "dispatchEvent", …)` (Rust) are host → JS;
- event names must match exactly on both sides (`demo:pong` ≠ `demo:Pong`);
- payloads must be JSON-representable;
- never do slow work in a listener, and never throw from one (it is only logged, never sent back).
