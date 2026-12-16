# Host capability matrix

Axon's semantics (calls, properties, events, codec, multiple controllers, out-of-process controllers) are identical on every host. Hosts differ only in **window capabilities**, which the front end reads synchronously from `Axon.caps` and degrades on.

Three hosts today:

| Host | Install | Notes |
| --- | --- | --- |
| Qt (default) | `pip install axon-gui` | PySide6 + QWebEngine; `axon://` resources, crash diagnostics |
| pywebview | `pip install axon-gui pywebview` | System WebView (WebKitGTK / WebView2 / WKWebView); small, fast to start, frameless |
| Tauri 2 (experimental) | ships in the repo at `hosts/rust/tauri`; `cargo build --release` | Rust host; three-platform WebView; `.deb` bundling |

```python
from axon.hosts.pywebview import PyWebviewHost

host = PyWebviewHost()
host.register_controller(Echo())
host.open_window("main", "http://127.0.0.1:5173", {"frameless": True})
```

## Capabilities

| Capability | Qt | pywebview | Tauri 2 | How the front end checks |
| --- | --- | --- | --- | --- |
| Multiple windows | ✅ | ✅ | ⚠ host-created only | `window.multi` |
| Window control / state | ✅ 27 operations; state includes `alwaysOnTop` / `resizable` | ✅ 5 (minimize/maximize/restore/fullscreen/close); state includes geometry and focus | ✅ 9 operations + state | `window.control` |
| Screen info | ✅ (with work area) | ✅ | ✅ (6.0.13, with work area) | `window.screens` |
| Frameless window | ✅ (`AxonGUIOptions.frameless`, 6.0.12) | ✅ (whole-window drag) | ❌ | `window.frameless` |
| Self-drawn titlebar drag regions | ✅ (Windows `WM_NCHITTEST`, 6.0.12) | ❌ | ❌ | `window.drag` |
| Native menus | ✅ (`QMenu`; selection returns as a `windowMenu` event, 6.0.12) | ❌ | ❌ | `window.menu` |
| `axon://` + Range | ✅ | ❌ | ✅ (6.0.13) | `scheme.range` |
| Assets (images/files) | ✅ custom scheme | ✅ loopback HTTP (ephemeral 127.0.0.1 port) | ✅ `axon://` custom scheme (6.0.13) | `asset` |
| Renderer crash event | ✅ | ❌ | ❌ | `renderCrash` |
| Large-string codec | ✅ | ✅ | ✅ | `codec` |
| Tray | ❌ | ❌ | ⚠ declared only when created | `tray` |

**Capabilities that are not implemented are absent from `Axon.caps`.** Do not probe capabilities by calling and catching: read caps first. Unsupported host operations raise `AxonCapabilityError` instead of silently degrading.

## Degrading

```js
const caps = Axon.caps;

if (!caps.includes("window.frameless")) {
  // fall back to the system title bar
}

```

`Axon.caps` is an empty array before the channel connects; read it after `AxonInit()`, not during first paint.

## Why no sync / tray / devtools

None of these have a real implementation in the framework, so none are declared: `window.tray` and `devtools` are absent from every caps set (and `sync` was removed from the Qt host — webview IPC is Promise-based). `window.frameless` / `window.drag` / `window.menu` came back to the Qt host in 6.0.12 once all three prerequisites held (consumer: AxonShell 0.5 `ShellWindow`; ADR; assertions `host/frameless-window`, `shell/drag-regions`, `shell/menu-event` … in the multi-window harness). A cap comes back only with a real consumer, an ADR, and a conformance assertion. The extension route (and what each host would need) lives in the framework design doc, not in the user-facing API contract.

## Diagnosing a failed load

pywebview has no `loadFinished(bool)`, so the framework builds the result in two steps:

- before `open_window` it probes the URL once: `file://` checks existence, `http(s)://` checks connectivity; a failure dispatches `loadFailed` and leaves `host.last_load(name)["ok"]` as `False`;
- `ok` becomes `True` only when the `loaded` event arrives.

```python
host.open_window("main", "http://127.0.0.1:5173")
print(host.last_load("main"))   # {'ok': False, 'url': 'http://127.0.0.1:5173'}
```

Boundary: the probe only catches "server not up / wrong path"; a real navigation error (e.g. a 500 error page)
raises no event in pywebview — that one you have to read from the page.

## Choosing a host

- Sync calls, custom scheme resources, crash diagnostics → Qt.
- Small footprint and fast start, no Qt dependency → pywebview; frameless windows with whole-window drag work there.
- Cross-window calls and out-of-process controllers → both, with identical semantics.

## Keeping the capability table honest

The table is written down twice: this page and the two host constants (`PYSIDE6_CAPS` / `_PYWEBVIEW_CAPS`). A contract test in the framework repo pins them together:

```bash
cd core-py && uv run python tests/run_host_caps_tests.py
```

It asserts three things: every cap appears in a fixed vocabulary; both hosts match this page's matrix exactly; anything declared unsupported must raise `AxonCapabilityError` (never a silent no-op). CI runs it.

So adding a host capability is: change the expected sets in the test → change the host constant → change this page. Any mismatch fails.


## Tauri (Rust host, experimental)

`hosts/rust/tauri` (framework repo) is a minimal Tauri 2 + Rust host: the window comes from Tauri (WebKitGTK / WebView2 / WKWebView), controllers are written in Rust with `#[axon::controller]` from `sdk/rust`, and the front end uses `TauriTransport`.

```bash
cd hosts/rust/tauri
cargo build --release
AXON_WEB_ROOT=$PWD/web ./target/release/axon-tauri-host
```

Rust controllers can also call the front end: the host's `axon_controller::js::install` pushes requests into the page, the page registers `AxonController.register("MyJs", { ping: () => "pong" })`, and a controller calls `axon_controller::js::call("MyJs", "ping", vec![], 5000)` to get the value back (blocking until reply or timeout).

Scope: `call` / `get` / `set`, async reply push, large-string compression (≥256KB, same rules as the framework), cross-window `AxonCross.windows()` / `call` / `broadcast` / `emit`, window control (`axon_window_control`: hide/show/maximize/unmaximize/fullscreen/minimize/close/focus, with `axon_window_state`), `axon://` assets with Range (6.0.13), screen info (6.0.13), load results (`loadFailed` event and `last_load`, 6.0.13), and a tray (declared only when it was created successfully). Windows are created by the host (the example opens a second one with `AXON_TAURI_SECOND=1`); the JS side cannot open windows on its own.

Platforms: the window smoke runs in CI on Linux (WebKitGTK), Windows (WebView2) and macOS (WKWebView); `tauri build --bundles deb` produces a `.deb`.

`Axon.caps` declares `window.control`, `window.state`, `asset`, `scheme.range`, plus `window.screens` when monitors are present, `codec` when large-string compression is available, and `tray` when a tray is available. **No** sync calls (webview IPC is Promise-based; the main thread cannot block). It is not in `run_host_caps_tests.py` (that test only covers the Python hosts), so its caps and capabilities are guarded by the Tauri host verifier (`AXON_VERIFY=1`, 53 checks, zero skipped) and the three-platform smoke.
