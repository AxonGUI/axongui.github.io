## Cross-window calls to a not-ready window: three hosts, three failures (6.0.17 and earlier)

**Symptom**: a window is already listed by `AxonCross.windows()`, but its page has not finished `AxonInit()` (freshly opened, page still loading), and a targeted call to it behaves differently per host: some wait out the timeout (`AxonTimeoutError`, or `… 在 10s 内没有回包` on the host side), some fail at once with a message unrelated to the cause (``web `charts` 还没有 AxonPYCall 通道`` and the like); calling a closed window gives ``RuntimeError: web `x` not found`` on Python and `unknown_window:x` on Tauri; pywebview's `broadcast` result key is `webName`, while the other two hosts use `web`.

**Root cause**: a window enters the cross-window table as soon as it is created, but "the page finished `AxonInit()`" was not tracked as its own readiness state on any of the three hosts; each host papered over the call path with "channel missing / call timed out / method not found in the page", and the broadcast result shape was not aligned.

**Fix**: upgrade to `axon-gui>=6.0.18` (npm `^2.0.18`; Rust deps `axon-tauri-host` / `axon-controller` pinned to tag `v6.0.18`). The host records readiness per window (`AxonEnv.ready` sets it; page reload / crash / close clears it); calling a not-ready window **fails immediately** with `AxonWindowNotReadyError` (`code="WINDOW_NOT_READY"`, extends `AxonNotConnectedError`, message ``窗口 `x` 还没有就绪（页面还没有完成 AxonInit）``); a missing window raises `AxonNotConnectedError` uniformly (``web `x` not found`` / host side `窗口 x 不存在`); `broadcast` reports the not-ready window as `{web, ok: false, error: "AxonWindowNotReadyError: …"}`, `emit` skips it without counting, and pywebview's broadcast key is now `web`. On the JS side the rejection is `AxonRemoteError` whose `message` starts with `AxonWindowNotReadyError: …` or `AxonNotConnectedError: …`.

**Self-check**: open a window and `call` it before its page finishes `AxonInit()` — it fails with `AxonWindowNotReadyError` at once, not after the timeout; the not-ready entry in `broadcast` has `ok: false` and an `error` carrying `AxonWindowNotReadyError`; `emit`'s `count` excludes not-ready windows; a closed window reports ``web `x` not found``.

## MyGo host (6.0.19)

`hosts/go/mygo` is a module inside the repository; it is **not published to PyPI or npm**. It needs Go 1.27+ (a MyGo requirement) and is built from the checkout with `go build ./cmd/axon-mygo`. It drives the system WebView (WebKitGTK / WebView2 / WKWebView), so `Axon.caps` declares only `window.control`, `asset` and `scheme.range`, plus `window.screens` when displays exist and `codec` when compression is enabled; it does not declare `window.multi`, `window.frameless`, `window.drag`, `window.menu`, `tray` or `renderCrash`. A second window has to be created by the host (the demo uses `AXON_MYGO_SECOND=1`), while cross-window calls still go through `AxonCross`. Wire acceptance scripts with `AXON_VERIFY=1` + `AXON_VERIFY_JS`; the host reports through `AxonHost.Command`.

## Windows Tauri client self-check goes haywire (6.0.16 and earlier)

**Symptom**: with the Tauri host and `AXON_VERIFY=1` (`AXON_VERIFY_JS` clicking each example card on every page), on Windows some example cards show only one message (`steps` missing an entry), some cards are skipped (disabled, entries 1), and the `error` card's message shows up on the `property` card; the asset card's `fetch(axon://…)` reads `byteLength` 0; the same code passes on Linux / macOS.

**Root cause**: on Windows `on_page_load(Finished)` fires a second time for the same document — AxonDocs' `tauri.conf.json` window `url` is `index.html` (which is `http://tauri.localhost/index.html` on Windows), and the host `setup` navigated a window already at that URL, so WebView2 emits another `Finished` for the same-URL navigation; `VERIFY_SCRIPT` had no guard, the script was injected twice and two verify loops called `window.__axonVerify()` concurrently, racing on the page's cards and the global `activeSink`. Separately, wry reverts `http://axon.localhost/asset/…` to `axon://localhost/asset/…` before handing it to the protocol handler, while `assets::token_from_url` only accepted `axon://asset/…` and `http(s)://axon.localhost/asset/…` — so every asset request on Windows 404'd (only the 9-byte `not found` body came back).

**Fix**: upgrade to `axon-gui>=6.0.17` (npm `^2.0.17`; Rust deps `axon-tauri-host` / `axon-controller` pinned to tag `v6.0.17`). `VERIFY_SCRIPT` carries a `window.__AXON_VERIFY_STARTED` guard (one loop per document), `setup` skips windows already at the target URL, and `assets::token_from_url` accepts `axon://localhost/asset/…`.

**Self-check**: on Windows, `AXON_VERIFY=1 AXON_VERIFY_JS=scripts/verify_tauri.js` prints `VERIFY PASS`; bytes fetched through `Axon.asset()` match the source; `cargo test -p axon-tauri-host --lib` passes 4 checks on Linux; the `tauri-host-windows` job's "验收脚本同文档只跑一次" step passes.

## No host-side runtime API in the Rust host (6.0.15 and earlier)

**Symptom**: a controller written in Rust (Tauri host) can call the front end (`axon_controller::js::call`), but when it needs to list/open windows, do cross-window calls, emit events to pages, read/write `AxonStore`, or register assets, `axon_tauri_host` has no entry point for it.

**Root cause**: on 6.0.15 and earlier these capabilities exist only on the Python hosts (`AxonGUI` / `AxonCross` / `AxonEvent` / `AxonStore` / `AxonAsset`); the Rust host only implemented "front end calls host" and "host calls front end".

**Fix**: upgrade to `axon-gui>=6.0.16` (npm `^2.0.16`; Rust deps `axon-tauri-host` / `axon-controller` pinned to tag `v6.0.16`). `axon_tauri_host::{runtime, store, events, assets}` provides `windows` / `open_window` / `close_window`, `call_js` / `broadcast_js`, `emit` / `events::on`, `store::read` / `write`, `assets::from_bytes`, and more.

**Self-check**: `runtime::windows()` lists the main window; after `store::write("docs-store", "k", json!("v"))`, `store::read("docs-store", "k")` returns `"v"`; after `runtime::open_window("charts", …)`, `"charts"` shows up in `runtime::windows()`.

## Incomplete shell primitives on the pywebview host / process hangs after close (6.0.14 and earlier)

**Symptom**: using `ShellWindow` on the pywebview host, windows cannot maximize/restore (`window_control` only accepts 5 operations), `host.window_state(name)` always returns `null` for `minimized` / `maximized` / `fullscreen`, there is no `windowState` / `windowCloseRequested` event and the close guard does not work; or the process hangs after closing a window on the pywebview host.

**Root cause**: on 6.0.14 and earlier the pywebview host only declared 5 `window.control` operations, `window_state` had no event tracking or GTK read-back, and there were no `windowState` / `windowCloseRequested` events. Also pywebview's `js_bridge_call` thread calls `window.evaluate_js` to send the reply after the api callback returns; after GTK destroys the window that call never returns → the process does not exit.

**Fix**: upgrade to `axon-gui>=6.0.15` (npm `^2.0.15`). The pywebview host has 24 `window_control` operations (`flash` / `skip_taskbar` / `set_max_size` still raise `AxonCapabilityError`; `begin_system_move` / `system_menu` return `False` so the shell falls back to JS dragging), the same 11-field `window_state` (GTK reads back `minimized` / `maximized` / `fullscreen`; `focused` is still `null`), the `windowState` / `windowCloseRequested` / `windowClosed` events and a working close guard; the close sequence waits for the front-end api Promise to settle before `window.destroy()`.

**Self-check**: `window.control` is in `Axon.caps`; `AxonShell/tests/verify_pywebview.py` passes all 29 checks; `host.on("windowState", cb)` fires after maximize/restore/move; `window.drag` / `window.menu` / `tray` are still absent from caps.

## Older descriptions of the host capability matrix (6.0.13 and earlier)

**Symptom**: judging by `window_state` fields doesn't line up: reading `state.on_top` is always `undefined` on Qt (pywebview / Tauri return it); `state.resizable` exists only on Qt; `state.exists` only on pywebview; treating `state["minimized"] === false` as "not minimized" — on pywebview it is `null` (that host does not report it). Or `window.state` shows up in `Axon.caps` (Tauri) with no capability entry defining it, and docs mix `window.tray` with `tray`.

**Root cause**: on 6.0.13 and earlier the three hosts' `window_state` shapes differed (pywebview: `exists` + `on_top`; Tauri: `on_top` + `scale`; Qt: `alwaysOnTop` + `resizable`), pywebview returned `{exists: false}` for an unknown window while Qt raised; Tauri declared an extra `window.state` cap overlapping `window.control`; `tray` was not in the caps vocabulary.

**Fix**: upgrade to `axon-gui>=6.0.14` (npm `^2.0.14`). `window_state` is unified to 11 fields (`visible` / `minimized` / `maximized` / `fullscreen` / `focused` / `alwaysOnTop` / `resizable` / `x` / `y` / `width` / `height`), anything a host cannot observe is `null`, an unknown window raises `AxonNotConnectedError`; the `window.state` cap is removed (`window.control` covers it); the tray capability name is `tray` (declared conditionally by Tauri only).

**Self-check**: `host.window_state(name)` returns exactly those 11 keys; `s["minimized"] is None` means the host does not report it — do not treat it as `False`; `Axon.caps` must not contain `window.state`; `"window.tray" in caps` is `false`.

## Tauri host lacks assets / screen info / load diagnostics (6.0.12 and earlier)

**Symptom**: on the Tauri host, images from `Axon.asset()` (`axon://`) do not load, `Axon.window.screens()` is unavailable (no `window.screens` in caps), `host.last_load(name)` cannot show `ok: false` after a failed load, or error wording differs from the Python host.

**Root cause**: the Tauri host was the last one aligned with the Python host; on 6.0.12 and earlier it had no asset scheme, no screen info, and did not record load results. Protocol-level `method_not_found` / `property_not_found` were passed through as kernel wording.

**Fix**: upgrade to `axon-gui>=6.0.13` (npm `^2.0.13`; the Tauri template pins `axon-tauri-host` / `axon-controller` to tag `v6.0.13`).

**Self-check**: `Axon.caps` should contain `asset`, `scheme.range`, `window.screens`; calling a missing property should throw `RuntimeError: Property … of Controller … of Web … not found` with `e.detail` starting with `Traceback (most recent call last):`.

## Host-adapter import paths (since 6.0.7)

6.0.7 turned the host adapters into packages: `axon.hosts.qt` / `axon.hosts.pywebview` import exactly as before, but `axon.hosts.qt_magicgui` no longer exists — import `AxonMagicGUI` from `axon.hosts.qt.magicgui` (usually just `from axon import AxonMagicGUI`). The front-end transports' source paths are now `core-js/lib/hosts/{qt,pywebview,tauri}.ts`; the package export names (`QWebChannelTransport`, …) are unchanged.

## Logging to stdout from an external controller corrupts protocol frames (since 5.8.8)

**Symptom**: right after registering a Node/Go controller the first call fails with "the first
line is not hello" or "protocol version is …", yet running the same command by hand looks fine.

**Root cause**: protocol v1 carries JSONL over stdio and **stdout is protocol-only**. A
controller's logging (Node's `console.log`, Go's `fmt.Println`, C#'s `Console.WriteLine`) also
writes to stdout, so a log line lands before `hello` and the host tries to parse it as a frame.

**Fix**: redirect logging to stderr when the controller starts (Node: `console.log =
console.error`, or write with `process.stderr.write`; Go: `log.SetOutput(os.Stderr)`; C#:
`Console.SetOut(Console.Error)`). The host forwards the child's stderr to its own stderr.

**Self-check**: `node echo.mjs </dev/null | head -1` should be exactly `{"op":"hello",...}`.

# Known pitfalls and fixes

This page records what the "written but never run" call sugar turned into once a real dependency exercised
it. Every entry is **symptom → root cause → fix**, so you can match it against older code or a similar
problem.

## `e.message` is now a single line; the traceback lives in `e.detail` (since 5.8.6)

**Symptom**: code that logged or displayed `e.message` now shows only `ValueError: ...` and no location, or an assertion like "`e.message` contains `File ...`" stops holding after the upgrade.

**Root cause**: Python used to hand the frontend the raw `traceback.format_exc()`, so `e.message` was a multi-line block starting with `Traceback (most recent call last):` and the useful line sat at the end. Since 5.8.6 the payload is "one-line summary + newline + full traceback": `AxonRemoteError.message` takes the first line and `detail` keeps the rest.

**Fix**: upgrade to `axon-gui>=5.8.6` (npm `^1.5.4`). Read `e.detail` for the whole traceback; keep reading the first line of `e.message` when you only need the error type — it now looks like the last line of a Python traceback.

**Self-check**: `catch (e) { console.log(e.message, e.detail) }` — `message` should contain no newline and `detail` should contain `Traceback (most recent call last):`.

## Large arguments from Python to JavaScript arrived as a compressed block (5.4.3 – 5.8.3)

**Symptom**: `Axon(web).SomeController.fn(bigString)` — when `bigString` is ≥256KB and compressible, the JS function receives `{__axon_gz: "<base64>"}` instead of the string: `typeof x` is `object`, `x.length` is `undefined`, and `x.slice(...)` throws. Small arguments and incompressible strings behave fine, so this usually surfaces only on one large-text path.

**Root cause**: when compression landed in 5.4.3, `AxonPYCall._call` started gzipping arguments whenever `_js_codec` was set, but the front end's `AxonPYCallHandler.onCall` never decompressed. That commit's message claimed all four directions were wired; in fact `core-js/lib/AxonPYCallHandler.ts` was untouched, and the `js2py/big_string` check only compared lengths, which hid the gap.

**Fix**: upgrade to `axon-gui>=5.8.4` (npm `^1.5.2`; prefer `>=5.8.5` today — see the entry above). The same release also compresses return values of JS methods, gated by the `supports_codec_ret` capability flag so mixed old/new pairings fall back to plain text.

**Self-check**: run `codec/py2js_large_arg` in the verification suite on 5.8.4, or compare against an argument below 256KB.

## Property reads (`type=get`): large values were never compressed, and a colliding key could be decompressed by the front end (5.4.3 – 5.8.4)

**Symptom**: a controller **property** (not a method) whose value is ≥256KB always crossed as plain text — wasted bandwidth. Worse: when the property value happened to be a single-key `{"__axon_gz": "<valid base64>"}` object, the front end genuinely gunzipped it, so you read the decompressed payload instead of your object.

**Root cause**: the front end's `returnReceiverDecoded` decodes **every** `resolve`, but on the Python side only method calls went through `_maybe_encode` — the `type == "get"` branch was missed. Decoding and encoding were therefore not aligned in both directions.

**Fix**: upgrade to `axon-gui>=5.8.5` (npm `^1.5.3`). The same release turns a failed front-end decode from a silent pass-through into a `console.warn`, so "what you got is not the original value" shows up while debugging.

**Self-check**: on 5.8.5 run `codec/getvar_big_prop` and `codec/getvar_escaped_prop` from the test bed; or on 5.8.4 have a property return `{"__axon_gz": "<base64 of gzip('hi')>"}` — if the front end reads the string `hi`, you hit it.

## JavaScript side

### `await Axon.Ctl.prop` never resolves (old version)

- Symptom: `await Axon.TestController.counter` hangs, the Promise never settles; `.then(cb)` works fine.
- Cause: in `Axon.ts` the object literal member `then: () => {...}` was an **arrow function**, so it ignored
  `then`'s two arguments and the resolve value could never be delivered (`await` relies on exactly that).
- Fix: `then(onFulfilled, onRejected) { return promise.then(onFulfilled, onRejected) }`, same for
  `catch`/`finally`.

### `AxonInit()` throws in a plain browser

- Symptom: with no Qt channel the page goes blank, console shows `TypeError: Cannot read properties of undefined`.
- Cause: `initChannels()` only logged on failure and resolved anyway; the following
  `AxonPYCallHandler.init()` then read `AxonChannels.AxonPYCall` and blew up, so the caller had no way to
  know whether a backend existed.
- Fix: `initChannels()` returns `IAxonChannelStatus` and `AxonInit()` returns
  `{connected, ready, reason, objects, error}`; with no channel it returns `ready: false` instead of
  throwing. The documentation site's two modes switch on that value.

### The second `@AxonController()` reuses the first class name

- Symptom: with two classes using the default id, the second overwrote the first and JS could not reach it.
- Cause: the decorator closure rewrote `id` via `if (id === undefined) id = controller.name`, so on the
  second call `id` was no longer undefined.
- Fix: `const controllerId = id !== undefined ? id : controller.name`.

### Qt event names did not match

- Symptom: `AxonEvent.addListener("dragMove", ...)` / `"dragLeave"` never fired.
- Cause: Python dispatches `"dragMove"` / `"dragLeave"` (`AxonGUI.py`) while the JS typings declared
  `"dragMoveEvent"` / `"dragLeaveEvent"`.
- Fix: use Python's short names; `AxonQtEventMap` was updated to match.

## Python side

### `Axon("w").Ctl` raises `RecursionError`

- Symptom: `ax = Axon("w1"); ax.JSCallPYController` → `maximum recursion depth exceeded`.
- Cause: `JSController.__init__` assigned `self.web_name`, which went through `__setattr__` → `setVar` →
  `__getattr__` → read `self.web_name` → recursion.
- Fix: use `object.__setattr__` inside `__init__`; `__setattr__` only sends `setVar` and stores the Future
  in `_last_future` (the old `.result()` deadlocked on the main thread).

### `await Axon(w).Ctl.prop` raises `TypeError: __await__() returned non-iterator`

- Cause: `__await__` returned `future.result()`, i.e. a **value**, not an iterator.
- Fix: `return asyncio.wrap_future(self._ensure_get()).__await__()`.

### Cannot `await` a callback Future on the Python side

- Symptom: `await Axon(w).JSBridge.echo("hi")` → `TypeError: object Future can't be used in 'await' expression`.
- Cause: `concurrent.futures.Future` does not implement `__await__`.
- Fix: add `AxonFuture(Future)` with `__await__ = asyncio.wrap_future(self).__await__()`; `_call` returns it.

### The decorator registered only the first window

- Symptom: after `@AxonController(["webA", "webB"])` only `webA` could reach the controller.
- Cause: `return cls` sat inside the `for web_name in web_names` loop.
- Fix: return after the loop.

### A new window cannot find the `AxonEvent` controller

- Symptom: after `dispatchPYEvent` no Python listener fired; Python logged
  `RuntimeError: Controller AxonEvent of Web testWeb not found`.
- Cause: `AxonEvent` is an **instance** registered to `"*"`
  (`AxonController.register(AxonEvent, id="AxonEvent")`), but `auto_register` only merged the class
  registry, so instance entries under `"*"` were not inherited by windows created later.
- Fix: add `globalControllers` to `AxonJSCallHandler`; `register(..., "*")` records into it and
  `auto_register(web)` applies global instances before class instances.

### Dispatching `loadFinished` immediately loses the event

- Symptom: the counter is `0` on first load and only works after a refresh.
- Cause: Qt's `loadFinished` fires before the frontend handshake, so JS's `AxonPYCall.onCallSignal` was not
  connected yet and the message went nowhere.
- Fix: report in both directions. After initialisation JS calls `AxonEnv.ready()` (a new `@Slot()`), and
  `AxonGUI` waits for `_page_loaded` + `_js_ready` + `_load_finished_dispatched` before dispatching once via
  `QTimer.singleShot(0, ...)`.

### `AxonStore` ids got doubly wrapped

- Symptom: after `new AxonStore("demo")` the JS map key became `__AxonStore___AxonStore_demo____`.
- Cause: Python passed `self.controller_id` to `createStore`, while JS treats the argument as the store id.
- Fix: pass `self.id`.

### `AxonStore.shared` cannot add windows

- Symptom: `AttributeError: 'dict_keys' object has no attribute 'append'`.
- Cause: `SharedAxonStore.web_names` is a read-only property (it returns `AxonGUI.windows()`), but the
  inherited `add_web` called `append` on it.
- Fix: use `self._web_names` internally; `SharedAxonStore.web_names` returns `list(...)`.

### Python writes to the Store do not reach JS

- Symptom: after `store.foo = 1`, JS `prop("foo").get()` still returns the old value.
- Cause: `AxonStoreProperty.__set__` was dead descriptor code (no class attribute referenced it), and
  `AxonStoreBase.__setattr__` wrote every attribute straight into `__dict__`.
- Fix: `AxonStoreProperty` became a plain object with `_value` + `get()/set()/setFromPeer()/value`, and
  `AxonStoreBase.__setattr__` routes non-reserved names to `self.prop(name).set(value)`.

### `AxonMagicGUI.run()` raises `AttributeError: instance`

- Cause: `instance: "AxonMagicGUI | None"` was only a **type annotation**; no class attribute existed.
- Fix: explicit `instance: AxonMagicGUI | None = None`, and `run()` checks `is None`.

### Page loads before QWebChannel is attached (race)

- Symptom: intermittent `qt init fail`, cured by a refresh.
- Cause: `AxonWebEngineView.__init__` called `self.load(url)` first, then `setWebChannel()` and the seven settings.
- Fix: move `load()` to the end of initialisation.

## Environment

- **`libxkbfile1` is required**, otherwise `import axon` fails with `ImportError` (`AxonEngineView` imports
  `QtWebEngineCore`, which needs the system library).
- **Running the harness headless** needs `QT_QPA_PLATFORM=offscreen` and
  `QTWEBENGINE_CHROMIUM_FLAGS="--no-sandbox --disable-gpu --disable-dev-shm-usage"`.
- **Timers are throttled when the window is invisible**: offscreen, `setTimeout(100)` measured ~400 ms, so
  "timeout" tests must give the server-side sleep at least 3× headroom.

## Pitfalls from building this site's example UI

- **Swapping the button node with `v-if` / `v-else` fools automation**: after expansion the run button
  became a different `<button>`, the old node the script held stayed `disabled = false`, and the script read
  the flow before the example finished, producing an empty conclusion line. Fix: keep one node and only
  change its label and disabled state.
- **`runJavaScript` callbacks cannot carry JS objects**: returning `{a:1}` yields an empty/unusable value in
  PySide6; `JSON.stringify` first and `json.loads` on the Python side.
- **Do not express "no backend" with a disabled button**: disabling still requires the reader to understand
  why, and that sentence is meaningless on a static site. Instead, UI that needs the backend renders only
  when `connected` is true, so in web mode that block simply does not exist.

## A project generated by a packaged `axon-gui init` was incomplete

- Symptom: after `pip install axon-gui`, running `axon-gui init myapp` produced a project with no
  `vendor/axon-core/dist` (and no `vendor/axon-py`); `npm install` failed with
  `TS2307: Cannot find module 'axon-gui'`.
- Cause: `cli.py` only vendored when the package lived inside the repository; the installed-package branch
  copied the template only.
- Fix: merge both branches — outside the repo, download the GitHub archive and vendor `template/` +
  `core-js/` + `core-py/` the same way; commit `core-js/dist` (CI checks it matches `lib/`), and fall back
  to the matching prebuilt npm tarball when the archive has no `dist`.

## White page after packaging as a windowed exe (ERR_EMPTY_RESPONSE)

- Symptom: double-clicking `AxonDocs.exe` opens the window with the right title, but the content area shows
  `This page isn't working / 127.0.0.1 didn't send any data / ERR_EMPTY_RESPONSE`. Development mode
  (`python scripts/main.py`) is fine, and CI's `--smoke` is green.
- Cause: a windowed build (PyInstaller `--windowed`) has no console, so `sys.stderr` is `None`; yet
  `SimpleHTTPRequestHandler` calls `log_message()` for every request, and the old implementation wrote
  directly with `sys.stderr.write(...)`. Every request raised `AttributeError` at the logging step and the
  connection was dropped — the browser sees "the server sent no data". CI's `--smoke` runs in a shell with a
  console, where `stderr` exists, so it passed.
- Reproduce without packaging:
  ```python
  sys.stderr = None            # simulate a windowed exe
  urllib.request.urlopen(url)  # old implementation -> RemoteDisconnected
  ```
- Fix: null-safe logging in `docs/server.py` (plus `AXON_DOCS_LOG=path` to write a file), and
  `handle_one_request()` catches handler exceptions and answers 500 instead of dropping the connection.

## Client window "absurdly large" / "very slow first start"

- Window: the code hard-coded `view.resize(1280, 840)`. A 1280×800 VM or a 1080p laptop at 125–150%
  scaling is smaller than that, so the window overflowed the screen and the title bar was pushed off it.
  Fix: shrink to 94% of `screen.availableGeometry()` and centre it (`scripts/main.py: fit_to_screen`).
- Startup: PyInstaller `--onefile` unpacks 200+ MB into `%TEMP%\_MEIxxxx` on every launch and then waits for
  Defender to scan it, so cold start is inevitably slow. Fix: use the directory layout (`--onedir`, now the
  default) so the exe and dependencies stay in place and start instantly; `--onefile` remains an explicit
  option.

## A freshly published version that pip's index does not serve yet

**Symptom**: `https://pypi.org/pypi/axon-gui/<v>/json` already returns 200, but another repo's
CI fails on `pip install "axon-gui>=<v>"` with
`Could not find a version that satisfies the requirement axon-gui>=5.8.9`.

**Cause**: the per-version `/pypi/<pkg>/<v>/json` exposes the file, but the project-level index
(`releases` in `/pypi/<pkg>/json`, which `>=` resolves against) catches up 1–3 minutes later.

**Fix**: wait until the new version shows up in the project-level `releases`, then rerun the
failed job. Use the version URL to tell whether a release exists; use project-level `releases`
to tell whether pip can install it.

## Declared but not implemented (5.4.x–5.8.16)

`Axon.caps` used to advertise `window.frameless` / `window.tray` / `window.drag` / `devtools`,
none of which had a real code path: Qt only stored drag regions in `_axon_drag_regions` with no consumer,
and pywebview's `window_state` returned just `{exists}`. Apps gating on caps were getting an empty promise.

Since 5.8.17: unimplemented capabilities are not declared; `set_drag_regions` is gone from the host
contract; pywebview gained `frameless` / full `window_state` / `screens`. Gate on `Axon.caps`, never guess by host.

Since 6.0.12 the Qt host really implements `window.frameless` / `window.drag` / `window.menu` (consumer: AxonShell 0.5), so they are back in its caps; `window.tray` / `devtools` are still unimplemented and undeclared.

## `await Axon.controller` throws `Property then of Controller … not found`

**Symptom**: `const calc = await Axon.Calc;` throws `Property then of Controller Calc of Web … not found`, or the
promise never settles. Always reproducible before 5.8.3.

**Root cause**: to make `await Axon.Calc.counter` a property read, the controller-level proxy returns a function
with `then/catch/finally` hooked on for **every** property. So `await Axon.Calc` makes promise resolution read
`then`, find a function, treat the controller as a thenable and call it — which reaches Python as a `getVar("then")`
and fails (or hangs).

**Fix** (framework 5.8.3): the controller-level proxy and the root `Axon` return `undefined` for `then` and
`Symbol`. Per the Promise spec a non-callable `then` means "not a thenable", so `await Axon.Calc` resolves to the
proxy itself. Property-level thenables (`await Axon.Calc.counter`) are unchanged.

**Cost**: a controller or property literally named `then` is unreachable from JS (`Axon.then === undefined`).
That name belongs to the Promise protocol; any thenable has to give it up.

**Verified by**: `tools/accept_proxy_await.py`, 5/5 against a real QWebChannel (resolves, methods still reach
Python afterwards, no `then` error, property read still reports NOT_FOUND as a negative control).
