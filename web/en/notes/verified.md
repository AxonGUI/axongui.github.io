# Verification record

This record comes from the automated harness in `hosts/python/tests/`, not from a hand-written checklist: the
script loads the page in a real `QWebEngineView` over a real `QWebChannel` and exercises both channels,
properties, events, the store and main-thread tasks, writing results to `hosts/python/tests/last_report.json`.

Reproduce it:

```bash
cd hosts/python && uv sync --extra qt --extra dev   # first time: Python 3.12 + PySide6 + dev
sudo apt-get install -y libxkbfile1        # QtWebEngine runtime dependency
hosts/python/.venv/bin/python hosts/python/tests/run_web_tests.py
```

The 7.1.1 tier fixes the development regeneration loop in the Vite plugin and CLI: `unittest` **25 / 25** (including a new regression test that unchanged outputs are not rewritten), `mypy --strict` (38 files), `npx tsc --noEmit` and `npm run build` pass (dist stamp 3.1.1); in the `pywebview-vanilla` template, launching Vite after deleting generated outputs writes them exactly once (30 writes in 8 seconds before the fix), and `npm run types:check` passes.

7.1.0 adds Rust / Go controller extraction and multi-language client generation to `axon-gui types`: locally `unittest` **24 / 24** (including `test_typecodegen.py` and the new `test_typecodegen_langs.py`), `mypy --strict` (38 files), `tools/typecheck_hosts.py` and `pyright` report 0 errors, `npx tsc --noEmit` and `npm run build` pass (dist stamp 3.1.0); empty and populated generated clients in temporary Tauri / MyGo templates pass `cargo check --offline` and `go build`; the Chinese and English "type generation" pages are rewritten accordingly.

Current result: **76 / 76** assertions pass, together with **42 / 42** multi-window, **20 / 20** crash-recovery / channel-loss, **11 / 11** media, **4 / 4** caps-contract, **18 / 18** pywebview-host, **74 / 74** on the pywebview harness (the 2 Qt-only `py/magic_gui*` checks do not apply), **15 / 15** pywebview smoke, **53 / 53** Tauri-host checks and **53 / 53** MyGo-host checks with zero skipped, Go kernel unit tests **3 / 3**, MyGo host unit tests **2 / 2**, and all three MyGo templates (`mygo-vue` / `mygo-react` / `mygo-angular`) print `VERIFY PASS add=true` under Linux xvfb (resolved from module tags `sdk/go/v0.3.0` / `hosts/go/mygo/v0.1.0`) (`axon-gui` 7.0.0, 2026-12-22); `axon-shell` Qt self-verify 24 checks (1 platform SKIP) and pywebview **29 / 29**. The 7.0.0 tier moves the Python distribution root from `core-py` to `hosts/python` and moves the Qt entries (`AxonGUI` / `AxonGUIOptions` / `AxonMagicGUI`) to `axon.hosts.pyside6`, removing them from the top-level `axon` package (a breaking change; see pitfalls). The docs site's `scripts/verify_docs.py` passes **13 pages / 36 examples** on 7.0.0 (`verify_report.json` failures=0), and `scripts/verify_offline.py` passes as well. The 6.0.20 tier adds no front-end assertions: the base `axon-gui` package no longer depends on PySide6 (`[qt]` / `[webview]` extras), generated projects request the matching extra and ship `axon.hosts`, the no-Qt wheel import check passes, and `unittest` grows to 16 cases (2 new in `test_cli_packaging`). The 6.0.19 tier adds the MyGo (Go) host (`hosts/go/mygo`, Go 1.27+) and Go kernel (`Host` in `sdk/go`): Linux xvfb real-window smoke prints `SMOKE PASS`, the MyGo verifier reuses the same 53 checks as Tauri (`window/screens`, `window/state_geometry`, `load/last_load`, `load/last_load_failed`, …) with zero skips; Windows WebView2 and macOS WKWebView run smoke in CI jobs `go-host-windows` / `go-host-macos`, with `AXON_VERIFY_JS` set to `verify_once.js` to guard one verify loop per document. The 6.0.16 tier leaves assertion counts unchanged; the Rust host adds service APIs `axon_tauri_host::{runtime, store, events, assets}` (open/close windows, cross-window calls and broadcasts, events, store, assets) with 2 unit tests (events / store). The 6.0.17 tier leaves assertion counts unchanged; on Windows the Tauri client verify script now starts one loop per document (`window.__AXON_VERIFY_STARTED` guard plus `setup` no longer navigating a window already at the target URL), `assets::token_from_url` accepts the wry-reverted `axon://localhost/asset/…`, and Rust host unit tests go from 2 to 4 (`assets`). The 6.0.18 tier unifies not-ready-window cross-window behavior across the three hosts as fail-fast (`AxonWindowNotReadyError`, `WINDOW_NOT_READY`): the multi-window suite adds 5 checks (`not-ready/py-call`, `not-ready/py-emit-to`, `not-ready/js-call`, `not-ready/js-broadcast`, `not-ready/js-emit-skip`, 37→42), Rust host unit tests go from 4 to 8 (3 `cross`, 1 `runtime`), `unittest` passes 14 cases (including 4 in `test_window_not_ready.py`), and pywebview host-dispatch stays at 18 (the same `cross_window_call_and_broadcast` gains not-ready assertions and switches the broadcast result key from `webName` to `web`). The 6.0.15 tier leaves front-end counts unchanged; pywebview host-dispatch tests go from 15 to 18 and `AxonShell/tests/verify_pywebview.py` adds 29 checks (pywebview host: 24 `window_control` operations, the same 11-field `window_state`, `windowState` / `windowCloseRequested` events; unimplemented `window.drag` / `window.menu` / `tray` stay undeclared). The 6.0.14 tier changes no assertion counts (`window/state_geometry` now asserts the 11 fields including `alwaysOnTop` / `resizable`, the Tauri expectation set drops `window.state`, and the caps contract and host smoke assert `tray` is absent from the Python hosts' caps; `window_state` is the same shape on all three hosts). The 6.0.13 tier adds 4 Tauri-host checks (`window/screens`, `window/state_geometry`, `load/last_load`, `load/last_load_failed`); the Python hosts and front-end counts are unchanged. The 6.0.12 tier adds 5 multi-window checks (Qt shell primitives: frameless window, drag regions, native menu events, close guard and confirm) and 2 host-smoke checks; other counts are unchanged. The 6.0.7 tier adds no assertions (it only moves the host adapters); the two missing multi-window checks are the trimmed `set_drag_regions` (no longer declared since 5.8.17). Three of the multi-window checks are new in 5.8.6 and guard that a failed load is visible. The fourteen added since the 49-check run are the codec-parity checks, the two bugs they caught, two drift guards, one matrix that guards the protocol shape, and the two protocol-version checks added in 5.8.7 (see "Codec parity and protocol shape" below). macOS (arm64 and x86_64 runners) runs all of them too — see the macOS section at the bottom. (The tables below are the original 37-check snapshot kept for history.)

## JavaScript → Python

| Assertion | Result | Note |
| --- | --- | --- |
| `js2py/call` | ✅ | `await Axon.TestController.add(2, 3)` returns `5` |
| `js2py/call_spread` | ✅ | spread form `add(1, 2)` equals `add([1, 2])` |
| `js2py/call_spread_kwargs` | ✅ | packed form `with_kwargs([1], { b: 2 })` still works |
| `js2py/kwargs` | ✅ | kwargs arrive as the trailing object argument |
| `js2py/async` | ✅ | Python `async def` runs on its own loop, JS can await it |
| `js2py/timeout` | ✅ | rejected with `Timeout Error, py not return in Nms` |
| `js2py/error` | ✅ | Python exception → JS rejection carrying the original `ValueError: ...` |
| `js2py/getVar` | ✅ | `await Axon.TestController.counter` |
| `js2py/setVar` | ✅ | `Axon.TestController.counter = 42`, Python reads 42 |

## Python → JavaScript

| Assertion | Result | Note |
| --- | --- | --- |
| `py2js/call` | ✅ | `Axon(web).JSBridge.echo("hi")` returns a Future |
| `py2js/async_call` | ✅ | a JS `async` method's Promise resolves properly |
| `py2js/getVar` | ✅ | `Axon(web).JSBridge.value.get(1)` |
| `py2js/setVar` | ✅ | `Axon(web).JSBridge.value = 99` |
| `py2js/error` | ✅ | a JS throw surfaces as `JSRuntimeError` |
| `py2js/kwargs` | ✅ | Python kwargs arrive as the trailing object argument |
| `js2py/unknown_method` | ✅ | an unknown method rejects as `AxonRemoteError`/`REMOTE`; `message` is a single line `RuntimeError: Property ... not found` and the full traceback is in `detail` |
| `js2py/unknown_property` | ✅ | same for an unknown property (the `type=get` reject path) |

## Out-of-process controllers (5.8.8)

| Assertion | Result | Note |
| --- | --- | --- |
| `remote/call` | ✅ | `await Axon.Echo.add(2, 3)` returns `5` with the controller in another process |
| `remote/async` | ✅ | an `async` return value from a Node controller resolves |
| `remote/slow` | ✅ | a 50 ms async operation does not block the Qt main thread |
| `remote/getVar` | ✅ | `await Axon.Echo.total` reads a remote property |
| `remote/setVar` | ✅ | `Axon.Echo.total = 9` writes a remote property |
| `remote/setVar_visible` | ✅ | confirmed by the **remote method** `get_total()` (a local shadow property cannot fake this) |
| `remote/error` | ✅ | remote exception → `AxonRemoteError`/`REMOTE`, message contains `remote-boom` |

The same assertions run with the controller swapped to a Node or Go process:
`AXON_REMOTE_ECHO=node` / `AXON_REMOTE_ECHO=go python hosts/python/tests/run_web_tests.py` — both 72 / 72,
so the frontend code is unchanged. You can also host several controllers in one process: with
`AXON_REMOTE_MULTI=node` (or `go`) the bed runs 74 / 74, adding
`remote/multi_call` and `remote/multi_sibling`.
The Node and Go SDKs share the Qt-free conformance suite `sdk/node/conformance.mjs` — 22 / 22 (Node, Go, C#, Rust) with
one controller, 27 / 27 with several (for Go run `go -C sdk/go run ./echo` with
`AXON_CONFORMANCE_PROFILE=go`). Since 5.8.13 the suite has six more checks than 5.8.11: unknown property,
assigning to a method name, a 1 MiB round trip, and `kwargs` (Node accepts, Go rejects loudly) —
27 / 27 for all four SDKs; 5.8.13 added two protocol checks, and this round adds two routing checks (default single controller, explicit controller required when several) — the protocol error `type` must be `AxonInvokeError`
(same in both languages) and `set` returns an explicit `value: null`.
The controller SDK is its own npm package, `axon-controller` (`axon-gui` does not export it). Since 5.8.16 all four SDKs agree on single-controller default routing and the hello shape: a request without `controller` goes to the only controller in the process, and multiple controllers require it explicitly. The entry point `serve(a, b)` means the same as Go's
`axon.Serve(&A{}, &B{})`; `axon.Run` is the old entry name and stays only as an alias.
A compiled Go binary and a Node SEA single file (`sdk/node/build-sea.mjs`, ~121 MB) pass the same
suite: `go build -o /tmp/axon-echo ./echo`, then
`AXON_CONFORMANCE_PROFILE=go npx axon-conformance /tmp/axon-echo` → `共 19 条, 失败 0 条`;
`npx axon-conformance ./dist/sea/echo` also 19 / 0.

Note: since 5.8.4 the return value of a JS **method** called from Python is compressed too (the frontend compresses only when the backend advertises `supports_codec_ret`), so large return values no longer fall back to plain JSON; `codec/js2py_return_intact` guards that compression keeps them intact.

## Store / Event

| Assertion | Result | Note |
| --- | --- | --- |
| `store/js2py` | ✅ | JS `prop().set()` is visible to Python `prop().get()` |
| `store/js2py_shortcut` | ✅ | `store.set("k4", "via-set")` reaches Python |
| `store/js2py_get` | ✅ | `store.get("k")` returns the value (same name, same meaning on both sides) |
| `store/py2js` | ✅ | Python writes, JS reads |
| `event/py2js` | ✅ | `dispatch_js_event` reaches a JS `AxonEvent` listener |
| `event/js2py` | ✅ | `dispatchPYEvent` reaches a Python listener |
| `event/loadFinished` | ✅ | dispatched exactly once (`count=1`), never lost, never doubled |

## Codec parity and protocol shape (12 checks)

`AxonCodec.ts` and `AxonCodec.py` are two independent implementations kept in step by
the `_js_codec` handshake: values larger than 256 KiB that compress to at most 0.9 of
their size become `{"__axon_gz": ...}`, and a payload whose own key happens to be that
marker must be wrapped in `{"__axon_esc": ...}` on both sides. The first seven were
mutation-tested: removing either side's `__axon_esc` wrapper turns exactly one of them red. Two more
guard a different kind of drift: the constants each implementation hard-codes (threshold, ratio,
the two marker keys) can be changed on one side only while every behavioural assertion still passes,
so one check compares the two sources and another checks that the `axon-gui` running the suite is
this very source tree (a stale editable install would test the old code).
The final two cover the property-read return path: it was never compressed, and a property whose value
was a single-key `{"__axon_gz": ...}` object used to be genuinely gunzipped by the front end (fixed in
5.8.5); removing the fix turns one of them red.

The last one, `protocol/type_matrix`, guards a different failure: **a new return path shipping without
an assertion** (exactly how `get` was missed in 5.8.5). It reads the members of `JSCallType` from
`AxonJSCall.ts` and requires each to declare whether it produces a value and which assertion covers its
round trip — a new type, or a renamed/removed assertion name, turns it red.

| Assertion | Result | What it covers |
| --- | --- | --- |
| `codec/handshake_on` | ✅ | `_js_codec` is `True` after the handshake |
| `codec/escape_py2js` | ✅ | A Python return value with a `__axon_gz` key is not gunzipped by JS |
| `codec/escape_js2py` | ✅ | A JS argument with that key is not gunzipped by Python (checked by received type) |
| `codec/js2py_return_intact` | ✅ | A large JS method return value arrives intact |
| `codec/guard_handshake` | ✅ | With the handshake off, values pass through uncompressed |
| `codec/threshold_and_ratio` | ✅ | Below the threshold: no compression; incompressible: passed through |
| `codec/py2js_large_arg` | ✅ | Python passes a 2MB argument; JS receives a string (fixed in 5.8.4; it used to receive the compressed block) |
| `codec/const_parity` | ✅ | Threshold, ratio and both marker keys are identical in `AxonCodec.ts` and `AxonCodec.py` (source-level comparison) |
| `env/installed_matches_source` | ✅ | The `axon-gui` running the suite matches `hosts/python/pyproject.toml` |
| `codec/getvar_big_prop` | ✅ | A 300KB property read (`type=get`) arrives intact on the JS side |
| `codec/getvar_escaped_prop` | ✅ | A property whose key collides with the marker stays an object (not gunzipped into a string) |
| `protocol/type_matrix` | ✅ | Every member of `JSCallType` must declare whether it produces a value and which assertion covers its round trip; adding a type without coverage goes red |
| `protocol/version_parity` | ✅ | `AxonEnv.PROTOCOL_VERSION` and the `PROTOCOL_VERSION` in `AxonCodec.ts` must match (source-level comparison) |
| `protocol/mixed_handshake` | ✅ | With the backend made to look version-less, the frontend must keep compression off and not re-send `codec(true)`; both return after restoring |

## Python-side call sugar

| Assertion | Result | Note |
| --- | --- | --- |
| `py/sugar_no_recursion` | ✅ | `Axon("w1").Ctl` no longer raises `RecursionError` |
| `py/getVar_sync` | ✅ | `prop.get(timeout)` |
| `py/call_sync` | ✅ | `prop.call(...).result()` |
| `py/await_property` | ✅ | `await Axon(w).Ctl.prop` |
| `py/await_call` | ✅ | `await Axon(w).Ctl.func()` |
| `py/web_not_found` | ✅ | missing window → `RuntimeError: web 'x' not found` |
| `py/multi_web_decorator` | ✅ | `@AxonController(["a","b"])` registers both windows |
| `py/magic_gui_main_thread` | ✅ | `AxonMagicGUI.run()` really runs on the Qt main thread |
| `py/store_set` / `py/store_get_set_shortcut` | ✅ | `store.foo = v` and `store.set/get` stay in sync |
| `py/shared_store_web_names` | ✅ | `AxonStore.shared.web_names` readable and a list |
| `py/broadcast` | ✅ | `Axon.broadcast.*` reaches every window |
| `py/store_prop_api` | ✅ | `prop().get()/set()/value` agree |
| `py/store_set_visible_in_js` | ✅ | Python writes `k3='x'`, `bridgeValue=99`; JS sees them |

Both sides now expose the peer-write operation under one name, `setFromPeer` (JS
`AxonStore.setFromPeer(prop, value)`, Python `store.prop("k").setFromPeer(v)`); the old `PYSet` / `JSSet`
pair is gone. Python's `AxonCall` became `SimpleNamespace(call=..., setVar=..., getVar=..., broadcast=...)`,
so each function has exactly one implementation.

## The documentation site verifies itself

Every "Run this example" button in this handbook is clicked by a script, not eyeballed from a screenshot:

```bash
hosts/python/.venv/bin/python scripts/verify_docs.py       # real AxonGUI window, clicks every card
hosts/python/.venv/bin/python scripts/verify_offline.py    # QWebEngineView without a channel, pure-docs mode
```

`verify_docs.py` loads the build output, waits for the frontend handshake, clicks every card on the six
example pages and reads back the message flow rendered on the page. It covers the 7 Chinese example
pages plus 2 English ones (`/en/examples/call`, `/en/examples/event`, reusing the same example ids).
Latest run: **22 / 22** cards pass, each with a conclusion line. Highlights:

| Page | Example | Observed flow | Conclusion |
| --- | --- | --- | --- |
| `examples/call` | `call` | info → js2py → js2py | Python returned 5 |
| `examples/call` | `kwargs` | info → js2py → js2py | `{"hint":"...","label":"hi","sum":3}` |
| `examples/call` | `async` | info → js2py → js2py | `async:hi` (waited 300ms) |
| `examples/call` | `timeout` | info → js2py → error | JS gave up after 300ms, Python kept running |
| `examples/call` | `error` | info → js2py → error | the Python exception came back to JS |
| `examples/property` | `property` | info → js2py ×2 → info → js2py ×2 | 0 → write 42 → read 42 |
| `examples/py-to-js` | `pyToJs` | info → js2py → py2js → js2py | JS received `{hello: "from python"}` |
| `examples/py-to-js` | `pyToJsProperty` | info → js2py ×6 | `DocsJS.value` 7 → write 99 → 99 |
| `examples/event` | `eventPyToJs` | info → js2py → event → js2py | JS received `["hello from python"]` |
| `examples/event` | `eventJsToPy` | info → js2py ×4 | Python received `[[1,2,3]]` |
| `examples/event` | `stream` | info → js2py → event ×4 → js2py | 4 progress events plus `{done: 4}` |
| `examples/store` | `store` | info → js2py ×5 → py2js | JS writes seen by Python and vice versa |
| `examples/magicgui` | `magicgui` | info → js2py → js2py | confirmed to be on the Qt main thread |
| `examples/broadcast` | `broadcast` | info → js2py → py2js → js2py | the window received the broadcast |

The English site uses the same components (`theme/i18n.ts` picks strings from the current path and the
page `lang`), so buttons, the status bar and flow titles are verified in both languages;
`verify_offline.py` checks `/examples/call` and `/en/examples/call` by default.

Pure-docs mode (`verify_offline.py`) checks six things per page: `connected === false`, zero `.try-it` and
`.try-it__run` nodes (the interactive block is not rendered at all), zero `.axon-status` nodes, no
"needs a Python backend" / "documentation-only mode" strings anywhere, readable sample code, rendered
headings.

Both scripts start their own static server (`docs/server.py` handles VitePress clean URLs) and shut it
down afterwards.

## `axon-gui init` end to end

```bash
uv run axon-gui init demo                # template + core-js (with dist) + Python runtime vendored in
cd demo && uv sync
cd web && npm install && npm run build    # vue-tsc and vite both pass
cd ../.. && python main.py
```

One recorded run (offscreen real window, scripted click):

- page loaded: `_page_loaded = True`, frontend handshake `_js_ready = True`
- clicking "call Python" made Python print
  `onCall('js-to-py-arg1', 'js-to-py-arg2', kwargs={'jskwargs': 'jskwargs'})`
  — positional and keyword arguments both survive the template, channel and controller
- the generated `vendor/axon-core/dist` is self-contained (`promise-retry`, `uuid`, `qwebchannel` are
  bundled), so a `file:` reference needs no extra packages on the consumer side

## Window lifecycle and diagnostics

Since 5.8.6 a failed load is no longer treated as a successful one, which is why the multi-window
suite gained three checks. They open a window against a URL that cannot load and verify three
facts (the latter two fail once the fix is removed):

| Check | Result | What it pins |
| --- | --- | --- |
| `load/failure-recorded` | ✅ | `last_load = {"ok": False, "url": "...page.html"}` |
| `load/failure-not-ready` | ✅ | on failure `_page_loaded` stays `False` and `render_crashed` is `False` (not a crash) |
| `load/failure-event` | ✅ | Python receives `loadFailed` with `webName` in the payload |

The matching triage guide is "Blank window, crashes & load failures": `last_load` answers "did the
page itself arrive", `last_crash` answers "which window's renderer exited", and `loadFinished`
answers "are page and channel both ready".

## Windows 10 IoT Enterprise LTSC (real machine)

The same harness also ran inside a Windows guest (Windows 10 IoT Enterprise LTSC build 19044 in
Docker + QEMU/KVM, `C:\axon-test`, Python 3.12.10 + PySide6 6.11.1 win_amd64 wheels, fully offline,
per-user install):

| Item | Value |
| --- | --- |
| OS / build | Microsoft Windows 10 IoT Enterprise LTSC 10.0.19044.0 |
| Python | 3.12.10 (`InstallAllUsers=0`, under `%LOCALAPPDATA%\Programs\Python\Python312`) |
| PySide6 | 6.11.1 (`pip --no-index --find-links` from local wheels) |
| Result | **37 / 37 passed, 0 failed**, harness exit code 0 (the suite had 37 assertions then; it has 61 now and Windows has not been re-run on the larger suite) |
| Raw log | `verify/windows/axon-win-log.txt` |

Windows has no esbuild, so it runs `python run_web_tests.py --no-build` against the committed
`hosts/python/tests/web/axon.bundle.js`; otherwise the procedure matches Linux.

## Packaged client on a real Windows desktop (1280×800 VM)

The unpacked `AxonDocs/AxonDocs.exe` (v5.3.4, directory layout) was measured on the same guest:

| Check | Measured |
| --- | --- |
| Unzipping the 208 MB archive | 19.9 s (one-off) |
| Double-click → built-in static server reachable | **807 ms** |
| `GET /` | 200, 21,134 bytes |
| Double-click → window appearing (title `Axon 文档 · 可交互示例`) | 831 ms |
| Window size (desktop 1280×800, work area 1280×760) | 1219×753 at (30,23), fully visible and centred |
| Process footprint | 149 MB |
| Rendering + channel | home page complete; status bar "Python backend connected · AxonEnv, AxonJSCallHandler, AxonPYCall" |
| Clicking "Run this example" | 2 flow entries: `JS → PY Axon.DemoController.add(2, 3)` then `JS → PY result back in JS: 5` (12 ms), conclusion "✓ Python returned 5" |
| exe icon | the A mark in both title bar and taskbar |

The "white page + `ERR_EMPTY_RESPONSE`" bug was reproduced and fixed on this machine: in a windowed build
`sys.stderr` is `None`, so the static server's `log_message()` raised on every request and each one was
dropped. See [Pitfalls](/en/notes/pitfalls#white-page-after-packaging-as-a-windowed-exe-err-empty-response).

The earlier v5.3.3 single-file build behaved differently on the same machine: noticeably slower cold
start (unpacking 200+ MB every launch) and a hard-coded 1280×840 window that overflowed the screen. Both
were fixed in v5.3.4.

## macOS (5.8.0, both architectures)

macOS had no reading at all until now. `.github/workflows/macos.yml` runs the suites on two native runners:

| Runner | OS | Interface | Multi-window | Crash/loss | Window visibility |
| --- | --- | --- | --- | --- | --- |
| `macos-latest` (arm64) | macOS Tahoe 26.7.2 | 49 / 49 | 18 / 18 | 20 / 20 | 6 / 6 |
| `macos-15-intel` (x86_64) | macOS Sequoia 15.7.9 | 49 / 49 | 18 / 18 | 20 / 20 | 6 / 6 |

Both on Qt 6.11.1 with the `cocoa` platform plugin (not `offscreen`). The visibility check requires
`QWindow.isExposed()` to be true, a real window size, and a screen — so these greens are not
"headless counts as passing".

The window layer (`axon-shell`) ran `main.py --smoke` on the same runners:

```
[smoke] info={'connected': True, 'drag': True, 'regions': 3, 'platform': 'darwin', ...}
[smoke] window={... 'visible': True, 'focused': True, 'resizable': True}
[smoke] PASS
```

The client artifacts now include macOS: `AxonDocs-macos-arm64.tar.gz` (180.6 MB), unsigned —
clear the quarantine flag with `xattr -dr com.apple.quarantine AxonDocs` before opening.

### Runner-name gotcha

`macos-13` (Intel) has been retired by GitHub: putting it in a matrix does not fail, the job just
**queues forever**. The current x86_64 standard image is `macos-15-intel`; arm64 is `macos-latest`.

## Host capability matrix (5.8.17)

`Axon.caps` now lists only capabilities that are actually implemented. It used to advertise
`window.frameless` / `window.tray` / `window.drag` / `devtools`, none of which had a real code path —
apps gating on caps were getting an empty promise.

| Assertion | Result | How |
| --- | --- | --- |
| Qt caps are exactly 10 (incl. `window.frameless` / `window.drag` / `window.menu`; no tray / devtools) | 1 / 1 | bed `caps/honest` (real QtHost) |
| pywebview caps come back from the host (no longer empty) | 15 / 15 | CI "pywebview host (real WebKitGTK e2e)" smoke, `caps_frameless` |
| `frameless` reaches `create_window` | same | same |
| `window_state` carries geometry/focus, `screens()` is non-empty | same | same |
| pywebview host unit tests (incl. `axon_env`, probe, capability error, `window_state` None semantics) | 13 / 13 | `tests/run_pywebview_host_tests.py` |
| A failed load is diagnosable (probe fails → `loadFailed`, `last_load.ok=False`) | see below | `probe_and_last_load` in `tests/run_pywebview_host_tests.py` |
| Capability-table contract (fixed vocabulary / both hosts equal the doc matrix / unsupported ops raise) | 4 / 4 | `tests/run_host_caps_tests.py`, CI type-check job |

The same smoke runs on CI once on Linux (WebKitGTK), once on Windows (WebView2), and once on macOS (WKWebView);
see [Host capabilities](/en/guide/hosts).

The Tauri (Rust) host's window smoke also passes on all three platforms (`SMOKE PASS … win=ok`); window control is
asserted with a `hide`/`show` round trip, and the tray degrades gracefully (no `tray` cap) in containers without
appindicator.

## Proxy and `await` (5.8.3)

`await Axon.<controller>` used to trip over promise resolution reading `then` (see pitfalls). 5.8.3 makes the
controller-level and root proxies return `undefined` for `then`/`Symbol`, so the controller itself can be awaited.

| Assertion | Result | How it was measured |
| --- | --- | --- |
| `await Axon.tools` settles within 3 s | 5 / 5 | `tools/accept_proxy_await.py` (real QWebChannel, offscreen) |
| `.list()` still reaches Python afterwards | same run | same |
| no more `Property then …` | same run | same |
| property read `await Axon.tools.info` still NOT_FOUND | same run | negative control, proves only the controller level is guarded |

Regression: `accept_skeleton.py` 26 / 26 (AxonOps's `bridge.ts` now awaits the controller directly).

## Template repo

- The `templates` repo gained a `pywebview` template and a CI job of the same name (ubuntu-24.04 + WebKitGTK + xvfb): open a real window, `AxonInit()`, call `Axon.Greeter.greet()`, assert the reply — first run PASS on 2026-12-12.
- The template's `pyproject.toml` is generated from the framework's `deps` field (`pywebview>=6.2`) and never installs `axon-shell`.

## 6.0.8: template and host-directory unification

- Template ids now use a host-framework form (`pyside6-vue`, `pywebview-react`, `tauri-angular`, …; 10 in total including `pywebview-vanilla`). The old ids (`vue` / `react` / `angular`) remain as aliases, so `axon-gui init -t vue` still works.
- Tauri templates pin `src-tauri` to `tag = "v6.0.8"`; `--deps github` switches to a branch for unreleased changes.
- All four hosts now declare the `codec` cap (read via `AxonEnv.caps`); the `axon-gui` CLI gained a `serve-rust` alias.
- Readings: web 76 / 76, multi-window 32 / 32, conformance 22 / 22 single and 26 / 26 multi, parity 24 / 24.

## 6.0.9: portable assets and PyWebview host parity

- `AxonAsset` gained a URL factory and `read(token)`; PyWebviewHost serves `/__axon_asset/<token>/<name>` from a loopback HTTP server on an ephemeral port. Both `pyside6` and `pywebview` declare `asset` in caps.
- Asset assertions gate on `caps.asset`: Qt **76 / 76**, pywebview **74 / 0 / 0** (Linux and macOS WKWebView).
- PyWebviewHost now registers class-registered controllers (`auto_register` + `controllerDict`) and falls back to the kernel registry on dispatch misses.
- The Tauri host calls `window.__axonVerify()` under `AXON_VERIFY=1` and turns the result into `VERIFY PASS/FAIL` plus an exit code; the three Tauri templates use it for their open-window checks.
- Multi-window 32 / 0, resilience 20 / 0, media 11 / 0, caps contract 4 / 0, Tauri invoke smoke 12 / 12.

## 6.0.10: Tauri host loading Vite apps

- Tauri-host windows now use Tauri's own asset protocol (Windows `http://tauri.localhost`, elsewhere `tauri://localhost`). With the `axon://` URL from config, WebKitGTK did not load ES module scripts and the page stayed blank.
- `__axonHostEnv` is injected in setup and again on `on_page_load(Finished)`; the `AXON_VERIFY` hook only runs after page load.
- Locally (xvfb + WebKitGTK): `tauri-vue` template with `AXON_VERIFY=1` → `VERIFY PASS add=true`; host smoke → `SMOKE PASS`.
- Other readings unchanged: web 76/76, pywebview 74/0/0, multi 32/0, resilience 20/0, media 11/0.

## 6.0.11: Tauri verify flag

- Under `AXON_VERIFY=1` the Tauri host injects `window.__AXON_VERIFY = true` (setup and after page load); pages trigger verification from it without depending on the bundler's `import.meta.env`.
- The `tauri-angular` template's `frontendDist` is now `../web/dist/browser`.
- Locally (xvfb + WebKitGTK): both `tauri-vue` and `tauri-angular` → `VERIFY PASS add=true`.

## 6.0.12: window shell primitives (Qt) and axon-shell 0.5

- Qt host shell primitives: `AxonGUIOptions.frameless` (frameless window), `set_drag_regions` (Windows `WM_NCHITTEST` → `HTCAPTION`), native menus via `popup_menu` / `close_menu` / `system_menu`, `window_control` extended to 27 ops, `window_state` gained `alwaysOnTop` / `resizable`, `screens()` gained work areas. New caps: `window.frameless`, `window.drag`, `window.menu` (pywebview still has only `window.frameless`).
- Host events `windowState` / `windowCloseRequested` / `windowMenu` / `windowClosed`.
- `axon-shell` 0.5.0: host-agnostic `ShellWindow(host, …)`; `AxonShellWindow` stays as the Qt compatibility entry; `WindowBridge` leaves the public surface (old import emits a DeprecationWarning).
- Readings (Linux offscreen, `axon-gui` 6.0.12, 2026-12-16): web **76 / 76**, multi-window **37 / 37** (new: `host/frameless-window`, `shell/drag-regions`, `shell/menu-event`, `shell/close-guard`, `shell/close-confirm`), resilience 20 / 20, media 11 / 11, caps contract 4 / 4, pywebview host 15 / 15; `axon-shell` `tests/verify.py` 24 checks (incl. `hostwindow/state`, `hostwindow/maximize`, `hostwindow/close`).

## 6.0.13: Tauri host aligned with the Python host

- The Tauri host gained `axon://` assets (`AxonAsset`, in-memory / on-disk) with Range (206 / 416), `window.screens` (with work areas), geometry fields in `window_state`, the `loadFailed` event and `last_load` record, and error wording matching the Python host (`RuntimeError: Property … of Controller … of Web … not found`, with a `Traceback` first line in `detail`).
- Protocol errors (`method_not_found` / `property_not_found`) are translated at the host dispatch boundary; the Rust SDK keeps kernel wording, so the conformance suite is unchanged.
- Readings (Linux xvfb, `axon-gui` 6.0.13, 2026-12-16): Tauri host verifier **53 / 53**, 0 skipped (new `window/screens`, `window/state_geometry`, `load/last_load`, `load/last_load_failed`); Rust SDK conformance 22 / 22 single-controller and 27 / 27 multi-controller.

## 6.0.14: three-host capability matrix alignment (caps / `window_state`)

- Removed the Tauri `window.state` cap (overlapped `window.control`, no consumer, not in the vocabulary); the Tauri verifier's `__axonExpectedCaps` drops `window.state` and widens `forbid` to `sync` / `window.frameless` / `window.drag` / `window.menu` / `renderCrash`.
- `window_state` is the same shape on all three hosts (`visible` / `minimized` / `maximized` / `fullscreen` / `focused` / `alwaysOnTop` / `resizable` / `x` / `y` / `width` / `height`; fields a host cannot observe are `null`): pywebview drops `exists`, renames `on_top` → `alwaysOnTop`, adds `resizable`, and raises `AxonNotConnectedError` for an unknown window; Tauri renames `on_top` → `alwaysOnTop`, adds `resizable`, and drops `scale`.
- The caps vocabulary gains `tray` (11 words); Qt / pywebview do not declare it (the caps contract and pywebview host smoke assert `"tray" not in caps`); Tauri's conditional declaration is unchanged.
- Docs: `docs/design/host-protocol.md` §7 is now a three-host capability matrix; `spec/adding-a-host.md` vocabulary synced; the tray token in `ui-thread-and-shell.md` is `tray`.
- Readings (local Linux offscreen, `axon-gui` 6.0.14, 2026-12-16): web **76 / 76**, multi-window **37 / 37**, resilience 20 / 20, media 11 / 11, caps contract 4 / 4, pywebview host 15 / 15; `mypy --strict` 31 files clean; Tauri verifier (Linux xvfb) **53 / 53**, 0 skipped.

## 6.0.15: pywebview host gets the window shell primitives (S4)

- The pywebview host's `window_control` grows from 5 to 24 operations (new: `toggle_maximize`, `close_guard`, `confirm_close`, `always_on_top`, `set_title`, `show`, `hide`, `move_to`, `resize_to`, `move_by`, `set_bounds`, `center`, `activate`, `set_min_size`, `set_resizable`, `set_opacity`, `begin_system_move`, `system_menu`; `flash` / `skip_taskbar` / `set_max_size` still raise `AxonCapabilityError`, and `begin_system_move` / `system_menu` return `False` so the shell falls back to JS dragging).
- `window_state` is the same on all three hosts: on pywebview `minimized` / `maximized` / `fullscreen` are read back from GTK state (elsewhere tracked by events + control ops), `visible` is readable, `focused` stays `null`; `window_control` on an unknown window also raises `AxonNotConnectedError`.
- Host events `windowState` (coalesced at 60 ms) / `windowCloseRequested` / `windowClosed`; `close_guard` / `confirm_close` now work on pywebview.
- `run_on_ui`: GTK `GLib.idle_add`, WinForms `native.BeginInvoke`; cross-thread calls on platforms without an entry (Cocoa) raise `AxonNotConnectedError`.
- Fixed a pywebview close hang: wait for the front-end api Promise to settle (`window.__axonHandleReplies`) before `window.destroy()`, and skip `evaluate_js` in `_push` while closing.
- caps stay at 6 (`asset` / `codec` / `window.control` / `window.multi` / `window.screens` / `window.frameless`); `window.drag` / `window.menu` / `tray` are not declared.
- Readings (local Linux, `axon-gui` 6.0.15, 2026-12-16): web **76 / 76**, pywebview harness **74 / 74**, multi-window **37 / 37**, resilience 20 / 20, media 11 / 11, caps contract 4 / 4, pywebview host dispatch 18 / 18, pywebview smoke 15 / 15; `axon-shell` `tests/verify.py` Qt 24 checks (1 SKIP: the native menu item is Windows-only) and `tests/verify_pywebview.py` **29 / 29** (real WebKitGTK + openbox).

## 7.3.0: MCP adapter built into `axon-gui[mcp]`

- Moved the MCP protocol/transports/auth/audit code from the standalone `axon-gui-mcp` package into `axon.mcp`; added the `mcp` extra (`pip install "axon-gui[mcp]"`) and the `axon-gui mcp` entry point, keeping `axon-gui-mcp`.
- Readings (local Linux, `axon-gui` 7.3.0): `tests/test_tools.py` 10/10, `tests/test_mcp.py` 11/11; `mypy --strict` (45 files) and `pyright` 0 errors; `axon-gui mcp` stdio smoke passed. Wheel metadata exposes `Provides-Extra: mcp` and includes `axon/mcp/*`.

## 7.2.0: controller tool projection and optional MCP adapter

- `axon.tools`: `@tool`, `ToolRegistry`, argument schemas, timeouts/cancellation/progress, output truncation and `ToolResult.structured`.
- Optional `axon-gui-mcp`: stdio / local HTTP MCP server with Bearer auth, `dangerous` policy and JSONL audit; `@tool` methods appear in `tools/list`.
- Readings (local Linux, `axon-gui` 7.2.0): `tests/test_tools.py` 10/10, `mcp/tests/test_mcp.py` 11/11; `mypy --strict` (39 files + 6 MCP files), `pyright` 0 errors; CLI stdio smoke passed.
