# Host capability matrix

Axon has two layers:

- **Semantics** (calls, properties, events, codec, controllers, Store, cross-window) are identical on every host and are **not** part of `Axon.caps` — one front-end code base does not branch on the host for these.
- **Window and resource capabilities** differ per host; the front end reads `Axon.caps` to choose an implementation or degrade.

## The hosts

| Host | Install | Notes |
| --- | --- | --- |
| Qt (default) | `pip install "axon-gui[qt]"` | PySide6 + QWebEngine; `axon://` resources, crash diagnostics |
| pywebview | `pip install "axon-gui[webview]"` | System WebView (WebKitGTK / WebView2 / WKWebView); small, fast to start, frameless |
| Tauri 2 (experimental) | ships in the repo at `hosts/rust/tauri`; `cargo build --release` | Rust host; three-platform WebView; `.deb` bundling |
| MyGo (Go, experimental) | ships in the repo at `hosts/go/mygo`; `go build ./cmd/axon-mygo` (Go 1.27+) | Go host; MyGo drives the system WebView (WebKitGTK / WebView2 / WKWebView) |

`pip install axon-gui` installs only the Python SDK and kernel — no host dependency; install the matching extra from the table above (`[qt]` / `[webview]`).


> Starting with 7.0.0 the Python runtime distribution root lives under `hosts/python/`; import the Qt host entries (`AxonGUI` / `AxonGUIOptions` / `AxonMagicGUI`) from `axon.hosts.pyside6` (the top-level `axon` package no longer exports them).

```python
from axon.hosts.pywebview import PyWebviewHost

host = PyWebviewHost()
host.register_controller(Echo())
host.open_window("main", "http://127.0.0.1:5173", {"frameless": True})
```

## Semantics (identical on all hosts, not in caps)

| Semantics | Qt | pywebview | Tauri 2 | MyGo | How | Conformance assertions |
| --- | --- | --- | --- | --- | --- | --- |
| Front end → back end calls (sync return, async, kwargs, spread, timeout, error propagation) | ✅ | ✅ | ✅ | ✅ | `await Axon.Ctl.fn(x)` | `js2py/*`, `js/error` |
| Back end → front end calls / read property / write property | ✅ | ✅ | ✅ | ✅ | `Axon("web").Ctl.fn(x).result()`, `AxonCall.call(...)` | `py2js/*`, `codec/getvar_*` |
| Events: back end → front end, front end → back end | ✅ | ✅ | ✅ | ✅ | `AxonEvent.dispatch_event(name, data)`, `AxonEvent.on(name, cb)` | `event/*` |
| Large-string codec (gzip, ≥256KB, both directions) | ✅ | ✅ | ✅ | ✅ | automatic | `js2py/big_string`, `py2js/big_string`, `codec/*` |
| Multiple controllers and routing by name | ✅ | ✅ | ✅ | ✅ | `AxonController` / `register_controller` | `remote/multi_*` |
| Out-of-process controllers (protocol v1; Node / Go / C# / Rust SDK) | ✅ | ✅ | ✅ | ✅ | `sdk/*`, `RemoteController` | `remote/*` |
| `Axon.Store` | ✅ | ✅ | ✅ | ✅ | `Axon.Store.set / get` | `store/*` |
| Cross-window calls `AxonCross` (`windows` / `call` / `broadcast` / `emit`) | ✅ | ✅ | ✅ (the example opens a second window with `AXON_TAURI_SECOND=1`) | ✅ (the example uses `AXON_MYGO_SECOND=1`) | `AxonCross.web("B").Ctl.fn()` | multi-window harness `cross/*`, Tauri host `cross.rs` |
| Assets (`axon://` / images / files) | ✅ | ✅ | ✅ | ✅ | `Axon.Asset` | `asset/*` |

**Bidirectional async calls live in the semantics layer, not in caps.** Both directions are asynchronous: front end calls always return a Promise (even if the back-end function is sync); back-end calls are an `AxonPYCall` request plus a `call_id` asynchronous reply, never blocking the main thread. `Axon.caps` only describes window/resource capabilities a host has, not whether calls are async. A synchronous host → front-end call does not exist — the `sync` cap was declared once and later removed (see below).

## Window and resource capabilities (`Axon.caps`)

| Capability | Qt | pywebview | Tauri 2 | MyGo | Name in `Axon.caps` |
| --- | --- | --- | --- | --- | --- |
| Multiple windows (JS can open windows) | ✅ | ✅ | ❌ host-created only | ❌ host-created only | `window.multi` |
| Frameless window | ✅ (`AxonGUIOptions.frameless`, 6.0.12) | ✅ (`frameless`; whole-window drag) | ❌ | ❌ | `window.frameless` |
| Self-drawn titlebar drag regions | ✅ (Windows `WM_NCHITTEST`, 6.0.12) | ❌ | ❌ | ❌ | `window.drag` |
| Native menus | ✅ (`QMenu`; selection returns as a `windowMenu` event, 6.0.12) | ❌ | ❌ | ❌ | `window.menu` |
| Tray | ❌ | ❌ | ⚠ declared only when actually created | ❌ | `tray` |
| Window control / state | ✅ 27 operations | ✅ 24 operations | ✅ 9 operations | ✅ 9 operations | `window.control` |
| Screen info | ✅ (with work area) | ✅ | ✅ (when monitors exist) | ✅ (when displays exist) | `window.screens` |
| `axon://` + Range | ✅ | ❌ | ✅ (6.0.13) | ✅ | `scheme.range` |
| Renderer crash event | ✅ | ❌ | ❌ | ❌ | `renderCrash` |
| Assets (images / files) | ✅ `axon://` | ✅ loopback HTTP (ephemeral 127.0.0.1 port) | ✅ `axon://` (6.0.13) | ✅ `axon://` (Windows `http://axon.localhost/asset/…`) | `asset` |
| Large-string compression | ✅ | ✅ | ✅ (when the codec channel is available) | ✅ (when the codec channel is available) | `codec` |

`window.control` operations:

| Host | Operations |
| --- | --- |
| Qt | `minimize` `maximize` `restore` `close` `toggle_maximize` `toggle_fullscreen` `fullscreen` `flash` `set_opacity` `always_on_top` `skip_taskbar` `set_title` `set_min_size` `set_max_size` `set_resizable` `show` `hide` `activate` `center` `set_bounds` `move_to` `resize_to` `move_by` `close_guard` `confirm_close` `begin_system_move` `system_menu` |
| pywebview | `minimize` `maximize` `restore` `toggle_maximize` `fullscreen` `toggle_fullscreen` `close` `close_guard` `confirm_close` `always_on_top` `set_title` `show` `hide` `move_to` `resize_to` `move_by` `set_bounds` `center` `activate` `set_min_size` `set_resizable` `set_opacity` `begin_system_move` `system_menu` |
| Tauri 2 | `close` `minimize` `maximize` `unmaximize` `fullscreen` `unfullscreen` `focus` `hide` `show` |
| MyGo | `close` `minimize` `maximize` `unmaximize` `fullscreen` `unfullscreen` `focus` `hide` `show` |

## `window_state` fields and `null`

Every host returns the same field set:

`visible` `minimized` `maximized` `fullscreen` `focused` `alwaysOnTop` `resizable` `x` `y` `width` `height`

**A field the back end cannot observe is `null` — meaning "this host does not report it", not "it is not minimized".** An unknown window raises `AxonNotConnectedError` (Tauri returns an error string with the same meaning).

| Field | Qt | pywebview | Tauri 2 | MyGo |
| --- | --- | --- | --- | --- |
| Geometry `x` `y` `width` `height`, `alwaysOnTop` | ✅ | ✅ | ✅ | ✅ |
| `resizable` | ✅ | ✅ | ✅ | ✅ |
| `minimized` `maximized` `fullscreen` | ✅ | ✅ (read back on GTK; tracked by events + control ops elsewhere) | ✅ | ✅ |
| `visible` `focused` | ✅ | `visible` ✅, `focused` `null` (no such attribute) | ✅ | ✅ |

```python
state = host.window_state("main")
if state["minimized"] is None:
    pass  # this host does not report it — do not treat it as a state
```

## `screens()`

Each entry has `x` `y` `width` `height` `scale` `primary`; Qt adds the four work-area fields `workX` `workY` `workWidth` `workHeight`. Supported on every host (Tauri and MyGo declare `window.screens` when displays exist).

## Events

Python-side `AxonEvent` events dispatched by the host:

| Event | Qt | pywebview | Tauri 2 | MyGo | Triggered by |
| --- | --- | --- | --- | --- | --- |
| `loadFailed` | ✅ | ✅ (preflight failure) | ✅ (6.0.13) | ✅ | page failed to load; `{webName, url}` |
| `windowClosed` | ✅ | ✅ | ❌ | ❌ | window closed |
| `windowCloseRequested` | ✅ | ✅ (6.0.15) | ❌ | ❌ | user clicked close while a close guard is registered (`close_guard`) |
| `windowState` | ✅ | ✅ (6.0.15) | ❌ | ❌ | window state changed (coalesced at 60 ms) |
| `windowMenu` | ✅ | ❌ | ❌ | ❌ | native menu item chosen (`{requestId, id}`) |
| `renderProcessCrashed` | ✅ | ❌ | ❌ | ❌ | renderer process crashed (cap `renderCrash`) |

`host.last_load(name)` (the `axon_last_load` command on Tauri, `last_load` in MyGo's `AxonHost.Command("state")`) returns `{"ok": bool, "url": str}` after a load attempt.

## Diagnosing a failed load

pywebview has no `loadFinished(bool)`, so the framework builds the result in two steps:

- before `open_window` it probes the URL once: `file://` checks existence, `http(s)://` checks connectivity; a failure dispatches `loadFailed` and leaves `host.last_load(name)["ok"]` as `False`;
- `ok` becomes `True` only when the `loaded` event arrives.

```python
host.open_window("main", "http://127.0.0.1:5173")
print(host.last_load("main"))   # {'ok': False, 'url': 'http://127.0.0.1:5173'}
```

Boundary: the probe only catches "server not up / wrong path"; a real navigation error (e.g. a 500 error page) raises no event in pywebview — that one you have to read from the page.

## Degrading

**Capabilities that are not implemented are absent from `Axon.caps`.** Do not probe capabilities by calling and catching: read caps first. Unsupported host operations raise `AxonCapabilityError` instead of silently degrading.

```js
const caps = Axon.caps;

if (!caps.includes("window.frameless")) {
  // fall back to the system title bar
}
```

`Axon.caps` is an empty array before the channel connects; read it after `AxonInit()`, not during first paint.

## Why no sync / devtools

These capabilities have no real implementation in the framework, so none are declared: `devtools` is absent from every caps set, and `sync` was removed from the Qt host (webview IPC is Promise-based). `window.frameless` / `window.drag` / `window.menu` came back to the Qt host in 6.0.12 once all three prerequisites held (consumer: AxonShell 0.5 `ShellWindow`; ADR; assertions `host/frameless-window`, `shell/drag-regions`, `shell/menu-event` … in the multi-window harness). The tray (`tray`) is implemented by the Tauri host and declared only when actually created; Qt / pywebview do not implement or declare it. These capabilities are optional extensions, not core semantics: adding one back requires a real consumer, an ADR, and a conformance assertion. The extension route (and what each host would need) lives in the framework design doc, not in the user-facing API contract.

Since 6.0.15 the pywebview host also has the shell primitives: `window_control` with 24 operations (`flash` / `skip_taskbar` / `set_max_size` still raise `AxonCapabilityError`; `begin_system_move` / `system_menu` return `False` so the shell falls back to JS dragging), the 11-field `window_state`, the `windowState` / `windowCloseRequested` / `windowClosed` events, and a working close guard (`close_guard` / `confirm_close`). `window.drag` / `window.menu` / `tray` are still not declared. `ShellWindow` works on pywebview directly — `AxonShell`'s `tests/verify_pywebview.py` runs 29 assertions on real WebKitGTK.

## Tauri (Rust host, experimental)

`hosts/rust/tauri` (framework repo) is a minimal Tauri 2 + Rust host: the window comes from Tauri (WebKitGTK / WebView2 / WKWebView), controllers are written in Rust with `#[axon::controller]` from `sdk/rust`, and the front end uses `TauriTransport`.

```bash
cd hosts/rust/tauri
cargo build --release
AXON_WEB_ROOT=$PWD/web ./target/release/axon-tauri-host
```

Rust controllers can also call the front end: the host's `axon_controller::js::install` pushes requests into the page, the page registers `AxonController.register("MyJs", { ping: () => "pong" })`, and a controller calls `axon_controller::js::call("MyJs", "ping", vec![], 5000)` to get the value back (blocking until reply or timeout).

Scope: `call` / `get` / `set`, async reply push, large-string compression (≥256KB, same rules as the framework), cross-window `AxonCross` (`windows` / `call` / `broadcast` / `emit`), window control (`axon_window_control`, the 9 operations above) and window state (`axon_window_state`, same fields as the `window_state` contract), `axon://` assets with Range (6.0.13), screen info (6.0.13), load results (`loadFailed` event and `last_load`, 6.0.13), and a tray (declared only when created successfully). Windows are created by the host (the example opens a second one with `AXON_TAURI_SECOND=1`); the JS side cannot open windows on its own. Since 6.0.16 the host side (Rust controller) also has service APIs under `axon_tauri_host::{runtime, store, events, assets}` — list/open/close windows, cross-window calls and broadcasts, emit and listen to `AxonEvent`, read/write the `AxonStore` shared with pages, and register assets; see "Host-side services" on the API page.

Platforms: the window smoke runs in CI on Linux (WebKitGTK), Windows (WebView2) and macOS (WKWebView); `tauri build --bundles deb` produces a `.deb`.

`Axon.caps` declares `window.control`, `asset`, `scheme.range`, plus `window.screens` when monitors are present, `codec` when large-string compression is available, and `tray` when a tray is available. There is **no** `window.state` (the early `window.state` overlapped `window.control` and had no consumer; removed in 6.0.14) and **no** sync call (webview IPC is Promise-based). The host is implemented in Rust and is not covered by `run_host_caps_tests.py` (which covers the Python hosts only); its caps and capabilities are guarded by the Tauri host verifier (`AXON_VERIFY=1`, 53 checks, zero skipped) and the three-platform smoke.

## MyGo (Go host, experimental)

`hosts/go/mygo` (framework repo) is a minimal MyGo + Go host: the window comes from MyGo (system WebView), controllers are Go code implementing `sdk/go`'s `Host`, and the front end uses `MyGoTransport`.

```bash
cd hosts/go/mygo
go build -o axon-mygo-demo ./cmd/axon-mygo
AXON_WEB_ROOT=$PWD/web ./axon-mygo-demo
```

`web/axon.bundle.js` is built from `core-js/lib/index.ts` (copy `dist/axon.umd.cjs` after `npm run build`). Go controllers can call the front end: `host.JSCall(web, "MyJs", "ping", nil, 5000)` blocks until a reply or timeout; registration and reply rules match the other hosts.

Scope: `call` / `get` / `set`, async reply push, large-string compression (≥256KB), cross-window `AxonCross` (`windows` / `call` / `broadcast` / `emit`), window control (`window_control` in `AxonHost.Command`, the 9 operations above) and window state (`window_state`, same field set), `axon://` assets with Range, screen info, load results (`loadFailed` event and `last_load`). Windows are created by the host (the example opens a second one with `AXON_MYGO_SECOND=1` and a failing one with `AXON_MYGO_BAD=1`); the JS side cannot open windows on its own. Host services are exposed as `Host` methods: list/open/close windows, cross-window calls and broadcasts, emit and listen to `AxonEvent`, read/write the shared `AxonStore`, register assets.

Platforms: the window smoke runs in CI on Linux (WebKitGTK), Windows (WebView2) and macOS (WKWebView); the Go module requires Go 1.27+ (a MyGo requirement).

`Axon.caps` declares `window.control`, `asset`, `scheme.range`, plus `window.screens` when displays exist and `codec` when the codec channel is available. There is **no** `window.multi`, `window.frameless`, `window.drag`, `window.menu`, `tray`, `renderCrash` or sync call. The host is Go and is not covered by `run_host_caps_tests.py` (Python hosts only); its caps and capabilities are guarded by the MyGo host verifier (`AXON_VERIFY=1`, 53 checks, zero skipped) and the three-platform smoke.

## Choosing a host

- Custom scheme resources, crash diagnostics → Qt.
- Small footprint and fast start, no Qt dependency → pywebview; frameless windows, window control/state, the close guard and the `windowState` / `windowCloseRequested` events are complete since 6.0.15; whole-window dragging uses the shell's JS fallback (there is no `window.drag` cap).
- Cross-window calls and out-of-process controllers → all three, with identical semantics; Tauri's windows are created by the host, JS cannot open them on its own.
- Rust for the window and the business logic, with zero Python runtime → Tauri host; controllers can be in Rust or still in Python / Node / Go / C# out of process.
- Go for the window and the business logic → MyGo host; controllers run in-process, or connect other languages' sidecars through `AxonRemote`.

## Adding a host / a language

Directory rules and steps are in the framework repo's [`spec/adding-a-host.md`](https://github.com/AxonGUI/Axon/blob/main/spec/adding-a-host.md) and [`hosts/README.md`](https://github.com/AxonGUI/Axon/blob/main/hosts/README.md):
Python adapters live in `hosts/python/<framework>/`, front-end transports in `core-js/lib/hosts/<framework>.ts`, native hosts in `hosts/<language>/<framework>/`; a new controller SDK must pass the 22+5 conformance suite.

## Keeping the capability table honest

The table is written on this page and in the host caps constants (`PYSIDE6_CAPS` / `_PYWEBVIEW_CAPS`; the Tauri caps live in `hosts/rust/tauri/src/lib.rs` and the verifier page `index_tauri.html`; the MyGo caps live in `hosts/go/mygo/host.go` and the verifier page `index_mygo.html`). A contract test in the framework repo pins the Python hosts and the fixed vocabulary together:

```bash
cd hosts/python && uv run python tests/run_host_caps_tests.py
```

It asserts three things: caps come only from the fixed 11-word vocabulary; both Python hosts match the expected sets exactly (which mirror this page's matrix); anything declared unsupported must raise `AxonCapabilityError` (never a silent no-op). CI runs it. The Tauri and MyGo hosts are each guarded by their own verifier (`__axonExpectedCaps` `need` / `forbid`) plus the three-platform smoke.

So adding a host capability is: change the expected sets in the test → change the host constant → change this page. Any mismatch fails.
