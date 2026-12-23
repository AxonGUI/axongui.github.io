# What is Axon?

**Host code on the backend, web on the frontend.**

Axon is a hybrid desktop framework: a host process owns the logic (Python or Rust), a web page owns the UI,
and the two can call each other — in code it looks like a local function call:

::: code-group

```js [JS → host]
const total = await Axon.Cart.total("CNY");
```

```python [host → JS (Python)]
Axon("MainView").Chart.redraw([1, 2, 3])
```

```rust [host → JS (Rust)]
use axon_controller::js;

js::call("MainView", "Chart.redraw", vec![serde_json::json!([1, 2, 3])], 5000)?;
```

:::

"Host" here means the process that owns the window and the logic: Python can open it with PySide6 or pywebview, Rust with Tauri 2 — and to the web page all three are the same API (differences are in the [host capability matrix](/en/guide/hosts)).

No IPC protocol to hand-write, no JSON plumbing, no glue for "how do I put a frontend build inside a window".

## What problem it solves

Three common starting points:

- **You want Python's or Rust's libraries, not widget layouts.** Data, files, serial ports, models live in the host;
  the UI should be HTML/CSS, not a widget tree.
- **You want the web ecosystem without a second runtime.** The host opens the window, reads local files,
  spawns processes. No Electron-style "main + renderer + bundler" stack.
- **You want a window, not a browser.** The result is a double-clickable desktop app with an icon,
  optional custom window chrome and native menus — and the same page can also be deployed as a plain
  documentation site (this site is exactly that).

Once the window exists, the real work is how the page and the host talk to each other. Axon makes that layer a
default part of the framework:

- **Both sides call each other like local objects.** The page calls a host method with
  `await Axon.Cart.total("CNY")`; the host calls a page function with `Axon("MainView").Chart.redraw([1, 2, 3])`.
  Methods, properties, events, keyword arguments, exceptions and timeouts all have first-class semantics —
  no channel names, JSON plumbing or bridge code to write.
- **Cross-window calls are built in.** `AxonCross.web("charts").Series.reload()` calls another window's JS
  directly, `AxonCross.broadcast(...)` sends to all windows at once, and `emit` / `emitTo` emit cross-window
  events. The host owns the window table; pages do not build their own channels.
- **Transport optimisation is automatic.** Calls made in the same event-loop turn are coalesced into one message;
  strings ≥ 256 KB are gzip-compressed automatically (when both sides support it); large blobs — images, PDFs,
  video — are served as `axon://` asset URLs that the browser reads directly, never through the channel or
  base64; Store reads hit a local cache and only writes send a message; window-state events are coalesced over
  60 ms.
- **One page, four hosts.** The same page has the same semantics on PySide6, pywebview, Tauri 2 and MyGo; Python
  controller code is shared between PySide6 and pywebview, while Rust and Go hosts use their own SDKs (only the few lines that open the window differ).
  Host capability differences are declared in `Axon.caps` — see the [host capability matrix](/en/guide/hosts).
- **Out-of-process controllers.** An existing Node / Go / C# / Rust service wrapped in an SDK is callable as
  `await Axon.Echo.add(1, 2)`; a crash only affects in-flight requests and the next call respawns it.
- **Types follow the interface.** `axon-gui types` generates frontend TypeScript types from Python controllers
  and Python stubs from JS controllers.

## What it is made of

| Package / repo | Role | Required |
| --- | --- | --- |
| [`axon-gui`](https://pypi.org/project/axon-gui/) (Python + npm) | Runtime: channels, `Axon` sugar, events, Store, cross-window (a Python package and a JS package) | yes |
| [`axon-shell`](https://github.com/AxonGUI/AxonShell) | Optional chrome: frameless window, drag/resize hit-testing, window controls, native menus | for custom title bars |
| [`templates`](https://github.com/AxonGUI/templates) | 13 starter templates: PySide6 / pywebview / Tauri 2 / MyGo hosts, in Vue 3 / React 19 / Angular 22, plus pywebview-vanilla | `axon-gui init` uses the Python-host templates; Tauri / MyGo templates are cloned from the repo |

## How one call travels

For `await Axon.Cart.total("CNY")`:

1. JS sends a `call` with a `call_id`;
2. it crosses the host channel (PySide6's `QWebChannel`, pywebview's WebView bridge, or Tauri's IPC) into the host process, which finds the controller by name and the method by name;
3. a plain method runs in a thread pool (for a Python host, `async def` runs on a dedicated asyncio loop);
4. the return value (or the exception) comes back with the same `call_id`, resolving or rejecting the Promise.

Details (threading, lazy properties, events, Store) are in [Architecture](/en/guide/architecture).

## The same async call, in each framework

"`await` a host method from the page" — the minimal code for the same call in each framework:

### Page side

::: code-group

```js [Axon]
const total = await Axon.Cart.total("CNY");
```

```js [Electron]
const total = await window.cart.total("CNY");   // preload: exposeInMainWorld("cart", …)
```

```js [Tauri]
import { invoke } from "@tauri-apps/api/core";
const total = await invoke("cart_total", { currency: "CNY" });
```

```js [pywebview]
const total = await window.pywebview.api.cart_total("CNY");
```

```js [Qt WebChannel]
new QWebChannel(qt.webChannelTransport, (channel) => {
  channel.objects.cart.total("CNY", (total) => { /* callback, not a Promise */ });
});
```

:::

### Host side

::: code-group

```python [Axon]
from axon import AxonController

@AxonController("Cart")
class Cart:
    def total(self, currency: str) -> float:
        return sum(price(row, currency) for row in rows)
```

```js [Electron]
// main.js — register the channel
ipcMain.handle("cart:total", async (_event, currency) => total(currency));
// preload.js — expose it to the page
contextBridge.exposeInMainWorld("cart", {
  total: (currency) => ipcRenderer.invoke("cart:total", currency),
});
```

```rust [Tauri]
#[tauri::command]
async fn cart_total(currency: String) -> Result<f64, String> {
    Ok(total(&currency))
}
// register in invoke_handler
tauri::Builder::default().invoke_handler(tauri::generate_handler![cart_total]);
```

```python [pywebview]
import webview

class Api:
    def cart_total(self, currency):
        return total(currency)

webview.create_window("Shop", "index.html", js_api=Api())
```

```python [Qt WebChannel]
from PySide6.QtCore import QObject, Slot

class Cart(QObject):
    @Slot(str, result=float)
    def total(self, currency):
        return total(currency)

channel = QWebChannel()
channel.registerObject("cart", Cart())
view.page().setWebChannel(channel)
```

:::

Electron / Tauri / pywebview / QWebChannel each require the name, parameters and bridge to be written on both
sides. On the Axon page side it is one `await`, and on the host side only the business function itself
(the Rust host is the same: an `#[axon]` method in an `#[axon_controller::controller]` impl, with the page
side unchanged).

## How it compares to Electron / Tauri / pywebview

| | Axon | Electron | Tauri | pywebview |
| --- | --- | --- | --- | --- |
| Backend | Python (PySide6 / pywebview host), Rust (Tauri host) or Go (MyGo host) | Node | Rust | Python |
| Ship another runtime | no (the host is Python, Rust or Go; the WebView is Qt WebEngine or the system WebView) | yes | no (system WebView) | no |
| Two-way calls | built in (host ↔ JS, same semantics on all four hosts) | roll your own IPC | commands/events | mostly one-way |
| Cross-window calls | built in (`AxonCross`: web / broadcast / emit) | relay via the main process, DIY | `emit` broadcast available; direct cross-window calls DIY | not built in |
| Transport | automatic batching, large-string gzip, `axon://` asset URLs, local Store reads | DIY | DIY | DIY |
| Bundle size | depends on the host: PySide6 large (bundles Qt WebEngine); pywebview medium (system WebView + Python runtime); Tauri small (system WebView + Rust binary) | large | small | medium |

Each host trades differently — see the [host capability matrix](/en/guide/hosts): PySide6 has the fullest
capabilities, pywebview keeps Python with a system WebView, Tauri gives you a Rust host with the smallest bundle; MyGo gives you a Go host on the system WebView.
If your logic is all JS, go straight to [Electron](https://www.electronjs.org/).

## When not to use it

- All logic is JS/TS: use Electron.
- You only need a read-only page: a static site is enough.
- Bundle size is the hard constraint: use the Tauri host, or plain Tauri.

## Next

Fastest round-trip → [Quickstart](/en/guide/quickstart);
how messages travel → [Architecture](/en/guide/architecture);
real calls → [Live examples](/en/examples/call).
