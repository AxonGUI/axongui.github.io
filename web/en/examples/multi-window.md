# Cross-window interaction

An Axon app can open several windows (each window has a name in the host). Windows can talk to each other: JS in window A can call JS in window B, or hit every window at once.

::: tip In one sentence
Windows have no direct channel to each other — every cross-window call is routed
through the host's window table, because the host is the only side that knows which windows are alive.
:::

## Two names, easily confused

The most common mistake in cross-window code is mixing up the **window name** and the
**controller name**:

| Name | Where it appears | Example |
| --- | --- | --- |
| Window name | The name the host passes when creating the window (the window-name argument / label) | `"charts"` |
| Controller name | id in `AxonController.register("Series", {...})` | `"Series"` |

```javascript
//                window name ↓   controller name ↓
await AxonCross.web("charts").Series.reload("600s");
```

In this page the windows are `main` and `charts`, and the controllers inside them are
`Shell` (host side) and `Series` (JS) — **window names are lowercase and point at a page,
controller names are capitalised and point at an object inside that page**. They do not
have to match; keeping them different makes the code easier to read.

## Three things you can do

<LangTabs>
<template #python>

| Goal | JS side | Python side |
| --- | --- | --- |
| List open windows | `AxonCross.windows()` | `AxonCross.windows()` |
| Call a JS method in one window | `AxonCross.web("charts").Series.reload()` | `AxonCross.call("charts", "Series", "reload")` |
| Hit every window | `AxonCross.broadcast({...})` | `AxonCross.broadcast("Toasts", "show", "Saved")` |
| Emit an event to all windows | `AxonCross.emit("theme:changed", "dark")` | `AxonCross.emit("theme:changed", "dark")` |
| Emit an event to one window | `AxonCross.emitTo("charts", "theme:changed", "dark")` | `AxonCross.emit_to("charts", "theme:changed", "dark")` |

</template>
<template #rust>

| Goal | JS side | Rust side (`axon_tauri_host::runtime`) |
| --- | --- | --- |
| List open windows | `AxonCross.windows()` | `runtime::windows()` |
| Call a JS method in one window | `AxonCross.web("charts").Series.reload()` | `runtime::call_js("charts", "Series", "reload", vec![], 5_000)` |
| Hit every window | `AxonCross.broadcast({...})` | `runtime::broadcast_js("Toasts", "show", vec![], Default::default(), &[], 5_000)` |
| Emit an event to all windows | `AxonCross.emit("theme:changed", "dark")` | `runtime::emit("theme:changed", &[json!("dark")], &[])` |
| Emit an event to one window | `AxonCross.emitTo("charts", "theme:changed", "dark")` | `runtime::emit_to("charts", "theme:changed", &[json!("dark")], 5000)` |

</template>
<template #go>

| Goal | JS side | Go side |
| --- | --- | --- |
| List open windows | `AxonCross.windows()` | `host.Labels()` |
| Call a JS method in one window | `AxonCross.web("charts").Series.reload()` | use JS `AxonCross` (no host-side cross-window call API in the Go host yet) |
| Hit every window | `AxonCross.broadcast({...})` | use JS `AxonCross.broadcast` (no host-side broadcast API in the Go host yet) |
| Emit an event to all windows | `AxonCross.emit("theme:changed", "dark")` | iterate `host.Labels()` and call `host.PushEventInbound(web, "theme:changed", "dark")` |
| Emit an event to one window | `AxonCross.emitTo("charts", "theme:changed", "dark")` | `host.PushEventInbound("charts", "theme:changed", "dark")` |

</template>
</LangTabs>

<AppOnly>

## Try it (really opens another window)

The buttons below are not an animation: click the first one and this page really opens a second
window called `charts` on your screen — it opens an **independent demo page**
(`/demo/cross-window.html`), not any page of this manual: four buttons on the left and a log column on
the right, there just to show which direction a cross-window call travels. Click the second one and the
call goes through the host into that page — **each window shows its own half**.

<CrossInbox />

::: tip Watch both windows
The `charts` window has buttons too: click "callback to the main window" there and "another window called
me" on this page gains a line at once; click the second button on this page and the `charts` log gains
"received Peer.ping".
:::

</AppOnly>

<LiveDemo id="crossOpen" />

<LiveDemo id="crossCall" />

<LiveDemo id="crossBroadcast" />

<LiveDemo id="crossEmit" />

<LiveDemo id="crossClose" />

## Calling one specific window

Say the `main` window wants the `charts` window to reload its data.

<HostTabs>
<template #pyside6>

```python [main.py]
from PySide6.QtWidgets import QApplication
from axon.hosts.pyside6 import AxonGUI, AxonMagicGUI

app = QApplication([])
AxonMagicGUI()
main = AxonGUI("main", "http://127.0.0.1:5173/")
charts = AxonGUI("charts", "http://127.0.0.1:5173/charts.html")   # [!code highlight]
```

</template>
<template #pywebview>

```python [main.py]
from axon.hosts.pywebview import PyWebviewHost

host = PyWebviewHost("http://127.0.0.1:5173/")
host.open_window("main", "http://127.0.0.1:5173/")
host.open_window("charts", "http://127.0.0.1:5173/charts.html")   # [!code highlight]
host.run()
```

</template>
<template #tauri>

```rust [src-tauri/src/main.rs]
use axon_tauri_host::builder;
use tauri::WebviewWindowBuilder;

fn main() {
    builder(vec![Box::new(Greeter)], "web")
        .setup(|app| {
            // windows are created by the host; the label is the window name
            WebviewWindowBuilder::new(app, "charts", tauri::WebviewUrl::App("charts.html".into()))
                .title("charts")
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tauri failed to start");
}
```

</template>
<template #mygo>

```go [main.go]
import (
	axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Greeter{})
if err != nil {
	panic(err)
}
mygo.App.WhenReady(func() {
	host.OpenWindow("main", mygo.WindowOptions{URL: "/", Title: "main", Width: 900, Height: 600})
	host.OpenWindow("charts", mygo.WindowOptions{
		URL: axonmygo.FrontendURL("charts.html"), Title: "charts", Width: 900, Height: 600,
	})
})
if err := mygo.App.Run(); err != nil {
	panic(err)
}
```

</template>
</HostTabs>

```javascript [charts.html]
// inside the charts window: register a JS controller others can call
import { AxonController } from "axon-gui";

AxonController.register("Series", {
  reload(range = "1d") {
    return loadSeries(range); // returning a Promise is fine
  },
});
```

```javascript [main.html]
// inside the main window: call Series.reload() in the charts window
import { AxonCross } from "axon-gui";

await AxonCross.web("charts").Series.reload("600s");
```

Positional arguments are spread just like `Axon.xxx`; use the packed form
`Series.reload([args], { kwargs }, timeoutMs)` when you need kwargs or a timeout.

The explicit form:

```javascript [main.html]
const value = await AxonCross.call({
  web: "charts",          // window name
  controller: "Series",   // controller name
  func: "reload",
  args: ["600s"],
  timeout: 5000,
});
```

## Hitting every window

For "everyone refresh" use a broadcast. Each window returns its own result and
**one failing window does not affect the others**.

```javascript [main.html]
import { AxonCross, AxonChannels } from "axon-gui";

const results = await AxonCross.broadcast({
  controller: "Toasts",
  func: "show",
  args: ["Settings saved"],
  exclude: [AxonChannels.AxonEnv.web_name], // skip yourself
});

for (const item of results) {
  if (!item.ok) console.warn(item.web, "did not get it:", item.error);
}
```

<LangTabs>
<template #python>

```python [main.py]
from axon import AxonCross

futures = AxonCross.broadcast("Toasts", "show", "Settings saved")

# wait for all of them; a broken window only shows up in its own entry
for item in AxonCross.results(futures, timeout=5):
    if not item["ok"]:
        print(f"{item['web']} failed: {item['error']}")
```

</template>
<template #rust>

The Tauri host has no Rust-side cross-window broadcast API: use JS `AxonCross.broadcast({ controller, func, args })`,
or have a Rust controller call `axon_controller::js::call("Toasts", "show", vec![...], 5000)` to reach the JS
controller in the main window (`js::call` pushes to the `main` window).

</template>
<template #go>

The Go host has no host-side cross-window broadcast API yet: use JS `AxonCross.broadcast({ controller, func, args })`,
or have a Go controller call `axon.JSCall("Toasts", "show", []any{"Settings saved"}, 5*time.Second)` to reach the JS
controller in the main window.

</template>
</LangTabs>

## Events

An event is "notify only, no return value" — lighter than a call. **Write the two
directions separately, never mixed:**

### Direction 1: JS fires → host listens

Typical case: the user clicks "export" in the `charts` window and the host side in the `main`
window should record it.

```javascript [charts.html]
import { AxonEvent } from "axon-gui";

// the JS side only sends
AxonEvent.dispatchPYEvent({ type: "series:exported", args: ["600s", 1280] });   // [!code highlight]
```

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonController, AxonEvent

@AxonController("main")
class Shell:
    def __init__(self) -> None:
        # the Python side only receives
        AxonEvent.add_listener("series:exported", self._on_exported)           # [!code highlight]

    def _on_exported(self, range: str, points: int) -> None:
        print(f"exported {range} with {points} points")
```

</template>
<template #rust>

The Tauri host does not expose user-side subscriptions to `AxonEvent.dispatchPYEvent` yet (the Rust SDK has no
`add_listener` counterpart); for JS → host events use another host tab, or let JS call a Rust controller method
directly (`await Axon.Shell.on_exported("600s", 1280)`).

</template>
<template #go>

```go [main.go]
host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Shell{})
if err != nil {
	panic(err)
}
host.OnEvent("series:exported", func(args []any) {
	fmt.Println("export event", args)
})
```

</template>
</LangTabs>

### Direction 2: host fires → JS listens

Typical case: the backend finished loading and tells every window about a theme change,
or tells just the `charts` window to refresh.

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonCross

AxonCross.emit("theme:changed", "dark")                   # every window's JS gets this
AxonCross.emit_to("charts", "series:reloaded", "600s")    # only the charts window
```

</template>
<template #rust>

The Tauri host has no Rust-side `AxonCross.emit` / `emit_to` (cross-window events); use JS
`AxonCross.emit(...)`, or for the main window
`axon_controller::js::call("AxonEvent", "dispatchEvent", vec![serde_json::json!({"type": "theme:changed", "args": ["dark"]})], 5000)`.

</template>
<template #go>

```go [main.go]
for _, web := range host.Labels() {
	host.PushEventInbound(web, "theme:changed", "dark")          // every window
}
host.PushEventInbound("charts", "series:reloaded", "600s")       // only the charts window
```

</template>
</LangTabs>

```javascript [charts.html]
import { AxonEvent } from "axon-gui";

// the JS side only receives
AxonEvent.addListener("theme:changed", (theme) => applyTheme(theme));
AxonEvent.addListener("series:reloaded", (range) => loadSeries(range));
```

::: warning How to remember
Events from `AxonCross.emit` / `emitTo` only reach **JS listeners** (they can be fired from the JS side or the host). The other way (JS → host) uses `AxonEvent.dispatchPYEvent({ type, args })`.
Do not mix them in one block.
:::

## Hover to see the types

`AxonCross.call()` targets one window, `windows()` lists the open ones, `broadcast()` returns one result per window.

```ts twoslash
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// 1. open a second window named charts
const windows = await Axon.DemoController.cross_open();
// → ["AxonDocs", "charts"]

// 2. call a JS controller inside it (that page registers Peer and DocsJS)
const reply = await AxonCross.web("charts").Peer.ping("cross-window call from AxonDocs");
// → { web: "charts", echo: "cross-window call from AxonDocs", at: "…" }

// 3. broadcast to every window, collect results per window
await AxonCross.broadcast({ controller: "DocsJS", func: "note", args: ["broadcast"] });

// 4. emit an event (fire-and-forget)
await AxonCross.emit("demo:cross", "event from AxonDocs");
```

## Window table and lifecycle

`AxonCross.windows()` returns the names of the windows that are **open right now**.

A window is listed as soon as the host creates it, but that does not mean the controllers in its page
have registered yet: until the page finishes `AxonInit()` and notifies the host, the window is **not ready**.
A targeted call to a not-ready window (`AxonCross.call` / `web()` / `emitTo`, or host-side `call_js` etc.)
**fails immediately** with the reason spelled out (``AxonWindowNotReadyError: 窗口 `charts` 还没有就绪（页面还没有完成 AxonInit）``)
instead of waiting for the timeout; `broadcast` still reaches the ready windows and returns
`{web: "charts", ok: false, error: "AxonWindowNotReadyError: …"}` for the not-ready one; `emit` skips
not-ready windows and does not count them. Wait for the other window to answer once (for example poll one
of its methods) before calling it for real.

All four hosts share this behavior; on the JS side these host errors arrive as
`AxonRemoteError`, whose `message` starts with `AxonWindowNotReadyError: …` or `AxonNotConnectedError: …`.

A window is removed from the table when it closes; calling a window that has already closed fails
immediately instead of hanging forever:

```
AxonNotConnectedError: web `charts` not found
```

To open a new window from JS, let the host do it:

<HostTabs>
<template #pyside6>

```python [controller.py]
@AxonController("main")
class Shell:
    def open_window(self, web_name: str, url: str) -> bool:
        from axon import AxonCross
        from axon.hosts.pyside6 import AxonGUI

        if AxonCross.has(web_name):
            return False
        window = AxonGUI(web_name, url)
        window.show()
        return True
```

</template>
<template #pywebview>

```python [controller.py]
@AxonController("main")
class Shell:
    def __init__(self, host) -> None:
        self.host = host

    def open_window(self, web_name: str, url: str) -> bool:
        if self.host.has_window(web_name):
            return False
        self.host.open_window(web_name, url)
        return True
```

</template>
<template #tauri>

Tauri windows can only be created by the host: use `tauri::WebviewWindowBuilder::new(app, name, url)` inside
`.setup(|app| { … })`, or keep an `AppHandle` in a Rust controller and call it from there. On the JS side,
`AxonCross.windows()` lists the live windows; Rust controllers can use `axon_tauri_host::runtime::{open_window, close_window, call_js}` (since 6.0.16).

</template>
<template #mygo>

```go [main.go]
func (s *Shell) Open_window(webName, url string) bool {
	for _, web := range s.host.Labels() {
		if web == webName {
			return false
		}
	}
	s.host.OpenWindow(webName, mygo.WindowOptions{URL: url, Title: webName, Width: 900, Height: 600})
	return true
}
```

The Go controller holds a `host` reference and calls `host.OpenWindow`; `host.Labels()` lists the open windows.

</template>
</HostTabs>

## Timeouts and errors

- **Timeout units depend on the tab**: on the JS side `timeout` is in **milliseconds**; on the host side use the unit of the language API shown in the tab.
- An exception in the target window travels back unchanged: a rejected Promise on JS, an exception / `Err` / `error` on the host side depending on the language.
- In a broadcast, one window timing out or failing only affects its own entry (`{web, ok:false, error}`).

::: warning Do not build a cycle
A → B → A calls are fine (they do not dead-lock), but do not write a recursion without an exit:
every cross-window call is a real round trip and a cycle keeps spinning. Return the value back instead.
:::

## Shared state across windows

If the requirement is "two windows see the same data", do not wire it with calls — use a shared Store:

```javascript [main.html]
import { AxonStore } from "axon-gui";

AxonStore.shared.set("theme", "dark"); // every window's shared store is updated
```

See [Store](/en/examples/store) for details.
