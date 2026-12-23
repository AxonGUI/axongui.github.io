# Host-side API (Python / Rust / Go)

The APIs for host-side controllers and for calling the frontend. The web-side `Axon.*` lives in
[JavaScript API](/en/api/javascript). The semantic layer is identical across all four hosts; on the
host side there are three languages — PySide6 and pywebview use Python (the same `axon` module),
the Tauri host uses Rust (`axon-controller` + `axon-tauri-host`), and the MyGo host uses Go (`sdk/go` +
`hosts/go/mygo`, see [Go controllers](/en/guide/controllers/go)).

<LangTabs>
<template #python>

```python
from axon import (
    AxonController, Axon, AxonCall, AxonEvent, AxonStore,
)
from axon.hosts.pyside6 import AxonGUI, AxonMagicGUI
```

The distribution name is `axon-gui`; the import name is `axon`. This tab covers the Python hosts:
PySide6 and pywebview share the `axon` module, so controllers, events, stores and `Axon(...)` calls to
the frontend behave the same on both. `AxonGUI`, `AxonMagicGUI` and crash recovery are PySide6 (Qt) only;
the pywebview host opens windows with `PyWebviewHost` — see the [host capability matrix](/en/guide/hosts).

## Types

The package ships `py.typed` (PEP 561), so `from axon.hosts.pyside6 import AxonGUI` is typed in your project and
mypy / pyright really check our annotations. The framework itself is maintained under `mypy --strict`
and CI guards against regressions.

The dynamic part (`Axon("web").AnyController`) is `Any` on the Python side — the controller name is only
known at runtime:

```python
from typing import Any, cast

future = Axon("MainView").Calc.add(2, 3)      # returns AxonFuture[Any]
sum_: int = future.result(5)
```

When you want strong typing, wrap it yourself:

```python
class CalcApi:
    def add(self, a: int, b: int) -> AxonFuture[int]: ...

calc = cast(CalcApi, Axon("MainView").Calc)
```

## `AxonGUI` — the window (PySide6)

```python
from PySide6.QtWidgets import QApplication
from axon.hosts.pyside6 import AxonGUI

app = QApplication(sys.argv)
view = AxonGUI("MainView", "http://127.0.0.1:8000/")   # window name + page URL
view.resize(1200, 700)
view.show()
app.exec()
```

| Argument | Meaning |
| --- | --- |
| `web_name` | window name, unique in the process; controllers and `Axon("...")` use it to find the window |
| `url` | page URL, `http://` or `file://` |
| `options` | `{"disable_native_context_menu": True}` turns off the native Qt context menu so the page can draw its own; `crash_recovery` / `crash_reload_limit` control what happens after a crash (see "After a crash") |

| Method / attribute | Meaning |
| --- | --- |
| `get_web(web_name)` | get a created window (class method) |
| `windows()` | names of all open windows |
| `registerChannel(id, obj)` | expose an extra QObject to the page |
| `web_name` | the window name |

Once the page has loaded and the JS channel is ready, the `loadFinished` event is dispatched to the page.

### After a crash (PySide6)

When the renderer process dies (the window is still there, the page process is gone), Axon does three things
instead of leaving you with a blank window:

1. every call to that window that is still waiting for a reply fails **immediately** with
   `AxonChannelLostError` (`CHANNEL_LOST`) — previously they hung forever unless you passed `timeout`;
2. the `renderProcessCrashed` event is dispatched on the Python side;
3. by default the page is reloaded, the channel re-handshakes, and calls work again.
   Current state lives on `view.render_crashed` / `view.last_crash`.

```python
from axon import AxonEvent

AxonEvent.add_listener(
    "renderProcessCrashed",
    lambda info: print(f"{info['webName']} crashed: {info['status']}, {info['failedCalls']} calls dropped"),
)
```

Event payload: `webName`, `status` (e.g. `KilledTerminationStatus`), `exitCode`, `failedCalls`, `willReload`.

Reloads are capped (3 in a row by default) and the counter only clears after the page has been stable for
5 seconds, so a crash-reload-crash loop stops itself. To take over the policy:

```python
view = AxonGUI("MainView", url, options={"crash_recovery": "none"})
```

With `"none"` Axon only records the state and dispatches the event, and does not reload.

## `AxonController` — letting JS call the host

```python
from axon import AxonController

@AxonController("MainView")            # available in this window only
class Calc:
    def add(self, a: int, b: int) -> int:
        return a + b

@AxonController()                      # available in every window, name = class name
class Common:
    ...
```

Signature: `AxonController(web_name="*", id=None, shared=False)`

| Argument | Meaning |
| --- | --- |
| `web_name` | a string or a list; `"*"` means every window (including windows created later) |
| `id` | controller name, defaults to the class name; JS calls `Axon.<id>.<method>` |
| `shared` | when `True`, all windows share one instance |

Instances are created lazily when the window (or the controller) is set up. Methods come in two flavours:

- `def method(...)` → runs on the worker pool
- `async def method(...)` → runs on the asyncio event loop

## `Axon` — calling JS

```python
from axon import Axon

js = Axon("MainView")              # window name

js.DocsJS.mirror({"hello": "world"}).result(5)   # call and wait for the result (seconds)
js.DocsJS.value.get(5)                            # read a JS property
js.DocsJS.value = 99                              # write a JS property (send and forget)
```

### `.result()` or `await`?

There is exactly one thing to check: **is the function you are in an `async def`?**

```python
@AxonController("MainView")
class Demo:
    def sync_method(self):                    # plain def -> use .result(timeout seconds)
        return Axon("MainView").DocsJS.mirror({"a": 1}).result(5)

    async def async_method(self):             # async def -> use await
        return await Axon("MainView").DocsJS.mirror({"a": 1})
```

`await` inside a plain `def` is a syntax error; `.result()` inside an `async def` blocks the event-loop
thread (other coroutines on the same loop cannot run while it waits). So this is not a style choice, the
pairing is mandatory.

| Form | Meaning |
| --- | --- |
| `js.Ctrl.fn(*args, kwargs={...})` | returns an `AxonFuture` |
| `js.Ctrl.fn(...).result(timeout)` | wait synchronously, raises on timeout |
| `await js.Ctrl.fn(...)` | wait asynchronously |
| `js.Ctrl.prop.get(timeout)` | read a property |
| `js.Ctrl.prop = v` | write a property |

If the window does not exist (or has closed), `.result()` raises `AxonNotConnectedError` (``web `X` not found``). If the window exists but its page has not finished `AxonInit()`, it fails immediately with `AxonWindowNotReadyError` (``窗口 `X` 还没有就绪（页面还没有完成 AxonInit）``) instead of waiting for the timeout. Errors thrown in JS arrive as `JSRuntimeError`.

## `AxonCall` — module-level functions

`AxonCall` is a namespace for four functions, equivalent to importing them directly:

```python
from axon import AxonCall

AxonCall.call("MainView", "DocsJS", "mirror", [{"a": 1}])
AxonCall.setVar("MainView", "DocsJS", "value", 99)
AxonCall.getVar("MainView", "DocsJS", "value")
AxonCall.broadcast("DocsJS", "note", ["hi"])       # returns list[Future], one per window
```

Signatures:

```python
call(web_name, controller_id, func, args=(), kwargs=None)
setVar(web_name, controller_id, var_name, value)
getVar(web_name, controller_id, var_name)
broadcast(controller_id, func, args=(), kwargs=None) -> list[Future]
```

## `AxonEvent` — events

```python
from axon import AxonEvent

AxonEvent.add_listener("demo:pong", handler)          # listen to events from JS
AxonEvent.add_listener("demo:once", handler, {"once": True})
AxonEvent.remove_listener("demo:pong", handler)
AxonEvent.remove_all_listeners("demo:pong")

AxonEvent.dispatch_event("demo:pong", 1, 2)           # dispatch inside Python only
AxonEvent.dispatch_js_event("MainView", "demo:event", ["hello"])   # send to the page
AxonEvent.dispatch_js_event_batch("demo:event", ["hello"], web_names="*")  # send to every window
```

Listeners run on a worker thread; an exception is only printed and does not affect the other listeners.

## `AxonStore` — cross-end key/value

```python
from axon import AxonStore

store = AxonStore("docs-store", "MainView")   # the name must match the other side
store.set("user", "travis")                    # write and sync to the page
store.get("user")                              # read the local cache
store.prop("theme").set("dark")
store.prop("theme").value
store.release()
```

| Member | Meaning |
| --- | --- |
| `AxonStore(id, *web_names, auto_create=True)` | same name reuses the store; `web_names` are the windows it serves |
| `get(name)` / `prop(name)` | read a key (local cache) |
| `set(name, value)` | write and push to every associated window |
| `setFromPeer(name, value)` | apply a JS write (framework internal) |
| `AxonStore.shared` | process-wide shared store |
| `release()` | unregister |

## `AxonMagicGUI` — back to the Qt main thread (PySide6)

```python
from PySide6.QtWidgets import QApplication
from axon.hosts.pyside6 import AxonMagicGUI

app = QApplication(sys.argv)
AxonMagicGUI()                        # create it once

def on_main() -> str:
    return "now on the Qt main thread"

result = AxonMagicGUI.run(on_main).result(5)
```

Calling `run()` before initialisation raises `RuntimeError: init AxonMagicGUI first`.

## Errors

| Class | `code` | When |
| --- | --- | --- |
| `AxonTimeoutError` | `TIMEOUT` | no reply from JS (also extends the builtin `TimeoutError`) |
| `AxonNotConnectedError` | `NOT_CONNECTED` | the target window does not exist / was closed |
| `AxonWindowNotReadyError` | `WINDOW_NOT_READY` | the target window exists but its page has not finished `AxonInit()` (extends `AxonNotConnectedError`, fails fast) |
| `AxonChannelLostError` | `CHANNEL_LOST` | the channel dropped mid-flight (page unloaded / renderer crashed) |
| `JSRuntimeError` | `JS_RUNTIME` | JS raised; the message is carried over |
| `AxonError` | `AXON` | base class of the five |

```python
from axon import Axon, AxonTimeoutError, JSRuntimeError

try:
    Axon("MainView").DocsJS.mirror({"a": 1}).result(5)
except AxonTimeoutError:
    print("JS did not answer in 5s")
except JSRuntimeError as exc:
    print("JS raised:", exc)
```

## `AxonCross` — cross-window

```python
from axon import AxonCross

AxonCross.windows()                       # ['main', 'charts']
AxonCross.has("charts")                   # True
AxonCross.call("charts", "Charts", "reload", "600s").result(5)
AxonCross.broadcast("Toasts", "show", "已保存")      # {web: Future}
AxonCross.emit("theme:changed", "dark")             # all windows
AxonCross.emit_to("charts", "theme:changed", "dark")  # one window
```

| Member | Meaning |
| --- | --- |
| `windows()` | names of all open windows |
| `has(web)` | whether that window is still open |
| `call(web, controller, func, *args, kwargs=None, timeout=None)` | call a JS method, returns a future; `timeout` is in **seconds** |
| `broadcast(controller, func, *args, kwargs=None, timeout=None, exclude=())` | hit every window, returns `{web: Future}` |
| `results(futures, timeout=None)` | wait for a group of broadcast results, returns `[{web, ok, value?/error?}]` |
| `emit(type, *args, exclude=())` | send an event to every window |
| `emit_to(web, type, *args)` | send an event to one window |

For a not-ready window (listed, but its page has not finished `AxonInit()`): `call` / `emit_to` fail immediately
(no waiting for `timeout`), `broadcast` returns per window
`{web, ok: False, error: "AxonWindowNotReadyError: 窗口 … 还没有就绪（页面还没有完成 AxonInit）"}`, and `emit` skips
them without counting. A window that does not exist or has closed raises `AxonNotConnectedError`
(``web `X` not found``) immediately.

## Exceptions

| Exception | When |
| --- | --- |
| `AxonNotConnectedError` (``web `X` not found``) | the window name does not exist (not created yet, or destroyed) |
| `AxonWindowNotReadyError` (``窗口 `X` 还没有就绪（页面还没有完成 AxonInit）``) | the window is listed, but its page has not finished `AxonInit()`; fails fast without waiting for the timeout |
| `JSRuntimeError` | a JS method threw; the message carries the original error |
| `TimeoutError` (from `Future.result`) | waiting for the result timed out |

## Self-check

The repository ships a real-WebEngine assertion suite (76 cases on the PySide6 verifier covering both
channels, the store, events and the call sugar; 74 on the pywebview verifier — the two Qt-only
`py/magic_gui*` cases do not apply):

```bash
hosts/python/.venv/bin/python hosts/python/tests/run_web_tests.py                 # PySide6
hosts/python/.venv/bin/python hosts/python/tests/run_web_tests.py --host pywebview  # pywebview
```

Other batches: multi-window 37, crash and lost-channel 20, `axon://` media 11, host-capability contract 4,
pywebview host 18. All readings are in the [verifier readings](/en/notes/verified).

</template>
<template #rust>

The Tauri host is written in Rust and uses two crates: `axon-controller` (controllers and the bridge to the
frontend) and `axon-tauri-host` (the Tauri host shell). Neither is on crates.io yet; depend on them by git
tag like the official Tauri template (the tag matches the framework version):

```toml [src-tauri/Cargo.toml]
[dependencies]
axon-controller = { git = "https://github.com/AxonGUI/Axon", tag = "v7.0.0" }
axon-tauri-host = { git = "https://github.com/AxonGUI/Axon", tag = "v7.0.0" }
serde_json = "1"
```

## `builder` — create the Tauri host

```rust [src-tauri/src/main.rs]
use std::path::PathBuf;
use axon_tauri_host::builder;

struct Greeter;

#[axon_controller::controller]
impl Greeter {
    #[axon]
    fn greet(&self, name: String) -> String {
        format!("Hello, {name}!")
    }
}

fn main() {
    let web_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../web/dist");
    builder(vec![Box::new(Greeter)], web_root)
        .run(tauri::generate_context!())
        .expect("Tauri failed to start");
}
```

`builder(controllers, web_root)` wires up the Tauri window plus the built-in `Axon.*` plumbing (`Axon` /
`AxonCross` / `AxonEvent`), the `axon://` asset protocol and the tray; `web_root` is the frontend build
output. Windows are created and closed by the host (a Tauri page cannot open windows on its own) — see the
[host capability matrix](/en/guide/hosts). The `AXON_REMOTE="command args…"` environment variable attaches an
out-of-process controller (see [remote controllers](/en/guide/remote-controllers)).

## Controllers — letting the page call Rust

```rust
use axon_controller as axon;

struct Greeter;

#[axon::controller]
impl Greeter {
    #[axon]
    fn greet(&self, name: String) -> String {
        format!("Hello, {name}!")
    }
}
```

Same protocol as Python's `@AxonController`:

| Convention | Rust |
| --- | --- |
| Controller name | the type name; JS calls `Axon.<TypeName>` |
| Methods | `#[axon]`; the method name is the default, `#[axon(name = "...")]` renames |
| Property read | `#[axon(get = "total")]` on `fn total(&self) -> i32` |
| Property write | `#[axon(set = "total")]` on `fn set_total(&mut self, value: i32)` |
| Arguments | `serde_json::from_value`; integers reject floats; kwargs match by parameter name |
| Return | must be `Serialize` |
| Errors | return `Result<T, InvokeError>`; `InvokeError::typed("RangeError", "message")` sets the JS type name |
| Execution | one worker thread per request, so a sync method never blocks the page (`async fn` not supported yet) |

```rust
#[axon]
fn checked(&self, n: i32) -> Result<i32, axon::InvokeError> {
    if n < 0 {
        return Err(axon::InvokeError::typed("RangeError", "n must not be negative"));
    }
    Ok(n)
}
```

The JS side receives an `AxonRemoteError` (`message` is one line, `detail` carries the remote details).

## Calling the frontend — `axon_controller::js`

The host can call the page in the other direction too. The Tauri host installs the reply bridge, so a
controller thread can use `axon_controller::js` directly:

```rust
use serde_json::json;

let mirrored = axon_controller::js::call("DocsJS", "mirror", vec![json!({"a": 1})], 5_000)?;
let value = axon_controller::js::get("DocsJS", "value", 5_000)?;
axon_controller::js::set("DocsJS", "value", json!(99), 5_000)?;
```

| Function | Meaning |
| --- | --- |
| `js::call(controller_id, prop, args, timeout_ms)` | call a JS method, blocking until the reply or timeout |
| `js::call_with_kwargs(controller_id, prop, args, kwargs, timeout_ms)` | call with keyword arguments |
| `js::get(controller_id, prop, timeout_ms)` | read a JS property |
| `js::set(controller_id, prop, value, timeout_ms)` | write a JS property |

Timeouts, unparsable replies, or a missing bridge (custom hosts without the Tauri wiring) all return
`Err(String)`. `js::call` blocks — do not call it on the Tauri main thread.

## Host-side services — `runtime` / `store` / `events` / `assets`

A Rust controller can open windows, call across windows, emit/listen for events and read/write `AxonStore`, just
like a Python host. The APIs live under `axon_tauri_host::{runtime, store, events, assets}`:

```rust
use serde_json::json;
use axon_tauri_host::{runtime, store, events};

// Windows: list / open (page path relative to frontendDist) / close
let webs = runtime::windows();
runtime::open_window("charts", "demo/cross-window.html", "charts", 900.0, 620.0)?;
runtime::close_window("charts")?;

// Cross-window: call a JS controller in one window, or broadcast to all
let note = runtime::call_js("charts", "DocsJS", "note", vec![json!("hi")], 5_000)?;
let results = runtime::broadcast_js("DocsJS", "note", vec![json!("hi")], Default::default(), &[], 5_000);

// Events: push AxonEvent to the page (received by AxonEvent.addListener), or listen for page events
let delivered = runtime::emit("demo:cross", &[json!("hi")], &[]);
events::on("demo:pong", |args| println!("{args:?}"));

// Store: shares the same table as the page's AxonStore
store::write("docs-store", "k", json!("v"));
let v = store::read("docs-store", "k");
```

| Module | Functions | Meaning |
| --- | --- | --- |
| `runtime` | `windows()` / `has_window(label)` | current window names (sorted) / whether a window exists |
| `runtime` | `open_window(label, page, title, width, height)` / `close_window(label)` | open a window on an in-app page (duplicate label errors) / close it (returns `Ok(false)` if absent); hops to the main thread automatically |
| `runtime` | `call_js(web, controller, func, args, timeout_ms)` / `call_js_with_kwargs(web, controller, func, args, kwargs, timeout_ms)` / `get_js(web, controller, prop, timeout_ms)` / `set_js(web, controller, prop, value, timeout_ms)` | call / read / write a JS controller in a specific window, blocking until the reply or timeout |
| `runtime` | `broadcast_js(controller, func, args, kwargs, exclude, timeout_ms)` | broadcast to all windows (optionally excluding some), returns `[{web, ok, value\|error}]` |
| `runtime` | `emit(event, args, exclude)` / `emit_to(web, event, args, timeout_ms)` | emit `AxonEvent` to pages, returns the number of windows reached / waits for one window's receipt |
| `runtime` | `run_on_main_thread(f)` / `is_main_thread()` / `main_label()` | run on the UI main thread (inline if already there) / main window label |
| `store` | `create(id, web)` / `remove_web(id, web)` / `read(id, key)` / `write(id, key, value)` | same table as the page's `AxonStore`; `write` pushes `setFromPeer` to windows holding that store |
| `events` | `on(event, listener)` | listen for events sent by the page's `AxonEvent.dispatchPYEvent`; the listener runs on the request thread — use `run_on_main_thread` to touch windows |
| `assets` | `from_bytes(data, name)` / `from_file(path)` / `release(url)` / `count()` | register an asset and return its URL (`http://axon.localhost/asset/…` on Windows, `axon://asset/…` elsewhere) |

Window-control operations of `Axon.window()` (minimize / maximize / always-on-top …) still go through the page's
`window_control`; the Rust side provides the host → page entry points above. The main window label is set by
`AXON_MAIN_LABEL`, defaulting to the first window in `tauri.conf.json`; `js::install` is installed on the main
window only, and `web_name` is the window label.

## Self-check

The Rust host verifier lives in the framework repo at `hosts/rust/tauri` (`AXON_VERIFY=1`, 53 cases, zero
skips); the cross-language protocol conformance suite is described in
[remote controllers](/en/guide/remote-controllers). Readings are in the
[verifier readings](/en/notes/verified).

</template>
<template #go>

The Go host (MyGo) uses two modules on the host side: `github.com/AxonGUI/Axon/sdk/go` (controller kernel and the bridge for calling the frontend) and `github.com/AxonGUI/Axon/hosts/go/mygo` (the MyGo host shell). Depend on them as Go modules, using the same tag as the framework:

```go [go.mod]
module example.com/myapp

go 1.27.3

require (
	github.com/AxonGUI/Axon/hosts/go/mygo v0.1.0
	github.com/AxonGUI/Axon/sdk/go v0.3.0
	github.com/egoist/mygo v0.11.1
)
```

## `New` — create the MyGo host

```go [main.go]
package main

import (
	axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

type Greeter struct{}

func (g *Greeter) Greet(name string) string {
	return "Hello, " + name + "!"
}

func main() {
	host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Greeter{})
	if err != nil {
		panic(err)
	}
	if err := host.JSInstall(); err != nil {
		panic(err)
	}
	mygo.App.WhenReady(func() {
		host.OpenWindow(host.MainLabel(), mygo.WindowOptions{
			Title:  "Axon MyGo",
			URL:    axonmygo.DefaultPage(),
			Width:  900,
			Height: 600,
		})
	})
	if err := mygo.App.Run(); err != nil {
		panic(err)
	}
}
```

`axonmygo.New(webRoot, controllers...)` creates the host and registers controllers; `JSInstall()` installs the host → page call bridge; `OpenWindow` opens the window inside `WhenReady`; `mygo.App.Run()` starts the event loop. `webRoot` is the frontend build output directory. The `AXON_MAIN_LABEL` environment variable sets the main window name (default `main`), and `AXON_REMOTE` can attach out-of-process controllers.

## Controllers — letting the page call Go

```go
type Echo struct {
	Total float64 `axon:"total"`
}

func (e *Echo) Add(a, b float64) float64 { return a + b }
func (e *Echo) Get_total() float64       { return e.Total }
```

| Convention | Go |
| --- | --- |
| Controller name | Struct type name (override with `axon.WithName("…")`) |
| Methods | Exported methods, first letter lowercased (`Add` → `add`) |
| Property read/write | Exported fields, first letter lowercased by default; rename with `axon:"total"`, hide with `axon:"-"` |
| Arguments | Positional only; a call with `kwargs` fails explicitly; integers reject fractional values instead of truncating |
| Return values | JSON-serializable values; if the last return value is `error`, a non-nil error rejects the JS promise |
| Errors | A custom error type implementing `AxonType() string` sets the type name JS sees |
| Execution | One goroutine per request, so the UI stays responsive; lock shared state yourself |

Controller instances must be passed as pointers (`&Echo{}`); a field colliding with a method name makes `New` fail. `axon.Serve(&Echo{})` is the legacy stdio-only entry for out-of-process controllers.

## Calling the frontend — `axon.JSCall` / `JSGet` / `JSSet`

After the host calls `host.JSInstall()` at startup to install the reply bridge, Go controller code can call directly:

```go
import (
	"time"

	axon "github.com/AxonGUI/Axon/sdk/go"
)

mirrored, err := axon.JSCall("DocsJS", "mirror", []any{map[string]any{"a": 1}}, 5*time.Second)
value, err := axon.JSGet("DocsJS", "value", 5*time.Second)
_, err = axon.JSSet("DocsJS", "value", 99, 5*time.Second)
```

| Function | Meaning |
| --- | --- |
| `axon.JSCall(controller, prop, args, timeout)` | call a JS method, blocking until the reply or timeout (`timeout` is a `time.Duration`) |
| `axon.JSCallWithKwargs(controller, prop, args, kwargs, timeout)` | call with keyword arguments |
| `axon.JSGet(controller, prop, timeout)` | read a JS property |
| `axon.JSSet(controller, prop, value, timeout)` | write a JS property |

## Host-side services — events / Store / assets / windows

```go
// Events: listen for the page's AxonEvent.dispatchPYEvent, or push events to the page
host.OnEvent("demo:pong", func(args []any) { fmt.Println(args) })
host.PushEventInbound("MainView", "demo:event", "hello from go")
host.QueueAxonEvent("demo:progress", map[string]any{"step": 1})

// Store: shares the same table as the page's AxonStore
host.StoreWrite("docs-store", "k", "v")
v := host.StoreRead("docs-store", "k")

// Assets: register bytes/file → URL
url := axonmygo.FromBytes(data, "chart.png")
axonmygo.ReleaseAsset(url)

// Windows: list / state / control
labels := host.Labels()
state, err := host.WindowStateOf("main")
err = host.WindowControl("main", "maximize")
```

| Member | Meaning |
| --- | --- |
| `host.OnEvent(event, listener)` | listen for events from the page; the listener runs on the goroutine that fired the event |
| `host.PushEventInbound(web, event, args...)` / `host.QueueAxonEvent(event, args...)` | push an event to one window / queue it after the current reply |
| `host.StoreRead(id, key)` / `host.StoreWrite(id, key, value)` | read/write the table shared with the page's `AxonStore`; writes push `setFromPeer` |
| `axonmygo.FromBytes(data, name)` / `FromFile(path)` / `ReleaseAsset(url)` / `AssetCount()` | register and release assets, returning a URL (`http://axon.localhost/asset/…` on Windows) |
| `host.Labels()` / `WindowStateOf(label)` / `WindowControl(label, op)` / `Screens()` | window table / window state / window control / screen list |
| `host.Command(web, op, arg)` | internal query/control entry used by the verifier and test pages |

## Self-check

The MyGo verifier lives in the framework repo at `hosts/go/mygo` (53 cases, zero skips); for the cross-language protocol conformance suite see [remote controllers](/en/guide/remote-controllers). Readings are in the [verifier readings](/en/notes/verified).

</template>
</LangTabs>
