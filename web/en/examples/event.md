# Events: both directions

<span class="channel-tag">both directions</span>

Calls return values; events do not. They suit "just tell me something happened": a button was clicked,
progress moved, the window finished loading.

An event name is any string and the payload is a JSON array. The two directions use two different
APIs — **write them separately, never mixed**:

| Direction | Sender | Receiver |
| --- | --- | --- |
| JS → host | `AxonEvent.dispatchPYEvent({ type, args })` | host-side listener (see the language tabs) |
| host → JS | host-side dispatch (see the language tabs) | `AxonEvent.addListener(type, fn)` |

Window broadcast (`AxonCross.emit`) is also host → JS; see
[cross-window interaction](/en/examples/multi-window). Host-side code is split into language tabs (Python / Rust / Go); the web-side code is the same on every host.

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
the Rust SDK has no `add_listener` counterpart. For JS → host events use another host tab, or call a
Rust controller method from JS instead (`await Axon.Greeter.onPong(1, 2, 3)`) — same effect, and it
can return a value.

</template>
<template #go>

```go [main.go]
import (
	"fmt"

	axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"
)

func main() {
	host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &DemoController{})
	if err != nil {
		panic(err)
	}
	host.OnEvent("demo:pong", func(args []any) {
		fmt.Println("received event", args)
	})
	// … start the window as usual
}
```

The listener runs on the goroutine that fired the event; use MyGo's main-thread dispatcher when you need the UI thread.

</template>
</LangTabs>

<LiveDemo id="eventJsToPy" />

Listeners run on a host worker thread / goroutine — **do not do slow work inside them**; hand heavy work to a queue or switch back to the UI thread for your host language.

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
`addListener` in every window gets it.

</template>
<template #go>

```go [main.go]
import (
	"time"

	axon "github.com/AxonGUI/Axon/sdk/go"
)

// send only: event name and payload (reaches JS-side AxonEvent.dispatchEvent)
_, err := axon.JSCall("AxonEvent", "dispatchEvent", []any{"demo:event", "hello from go"}, 5*time.Second)
_ = err
```

The MyGo host can also call `host.PushEventInbound("MainView", "demo:event", "hello from go")` (or `host.QueueAxonEvent(...)` to push after the current reply).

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

<LangTabs>
<template #python>

```python [controller.py]
def stream(self, count: int = 4) -> dict:
    for i in range(count):
        AxonEvent.dispatch_js_event(
            WEB, "demo:progress", [{"step": i + 1, "total": count}]
        )
        time.sleep(0.15)
    return {"done": count}
```

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::js;
use serde_json::json;

#[axon]
fn stream(&self, count: i64) -> serde_json::Value {
    for i in 0..count {
        let _ = js::call(
            "AxonEvent",
            "dispatchEvent",
            vec![json!("demo:progress"), json!({"step": i + 1, "total": count})],
            5000,
        );
        std::thread::sleep(std::time::Duration::from_millis(150));
    }
    json!({"done": count})
}
```

</template>
<template #go>

```go [main.go]
func (d *DemoController) Stream(count int) map[string]any {
	for i := 0; i < count; i++ {
		_, _ = axon.JSCall("AxonEvent", "dispatchEvent", []any{
			"demo:progress",
			map[string]any{"step": i + 1, "total": count},
		}, 5*time.Second)
		time.Sleep(150 * time.Millisecond)
	}
	return map[string]any{"done": count}
}
```

</template>
</LangTabs>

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
[host capability matrix](/en/guide/hosts#events), such as `loadFailed`, `windowClosed`,
`windowCloseRequested`, `windowState`, `loadFinished`. They work exactly like custom events, and the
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

- **Two directions, two APIs**: `dispatchPYEvent` is JS → host; host-side dispatch follows the language tab;
- event names must match exactly on both sides (`demo:pong` ≠ `demo:Pong`);
- payloads must be JSON-representable;
- never do slow work in a listener, and never throw from one (it is only logged, never sent back).
