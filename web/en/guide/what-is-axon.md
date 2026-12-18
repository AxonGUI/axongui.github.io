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

- **You want Python's or Rust's libraries, not widget layouts.** Data, files, serial ports, models live in the host;
  the UI should be HTML/CSS, not a widget tree.
- **You want the web ecosystem without a second runtime.** The host opens the window, reads local files,
  spawns processes. No Electron-style "main + renderer + bundler" stack.
- **You want a window, not a browser.** The result is a double-clickable desktop app with an icon,
  optional custom window chrome and native menus — and the same page can also be deployed as a plain
  documentation site (this site is exactly that).

## What it is made of

| Package / repo | Role | Required |
| --- | --- | --- |
| [`axon-gui`](https://pypi.org/project/axon-gui/) (Python + npm) | Runtime: channels, `Axon` sugar, events, Store, cross-window (a Python package and a JS package) | yes |
| [`axon-shell`](https://github.com/AxonGUI/AxonShell) | Optional chrome: frameless window, drag/resize hit-testing, window controls, native menus | for custom title bars |
| [`templates`](https://github.com/AxonGUI/templates) | 10 starters: PySide6 / pywebview / Tauri × Vue 3 / React 19 / Angular 22, plus pywebview-vanilla | `axon-gui init` for Python-host templates; clone the repo for Tauri |

## How one call travels

For `await Axon.Cart.total("CNY")`:

1. JS sends a `call` with a `call_id`;
2. it crosses the host channel (PySide6's `QWebChannel`, pywebview's WebView bridge, or Tauri's IPC) into the host process, which finds the controller by name and the method by name;
3. a plain method runs in a thread pool (for a Python host, `async def` runs on a dedicated asyncio loop);
4. the return value (or the exception) comes back with the same `call_id`, resolving or rejecting the Promise.

Details (threading, lazy properties, events, Store) are in [Architecture](/en/guide/architecture).

## How it compares to Electron / Tauri / pywebview

| | Axon | Electron | Tauri | pywebview |
| --- | --- | --- | --- | --- |
| Backend | Python (PySide6 / pywebview host) or Rust (Tauri host) | Node | Rust | Python |
| Ship another runtime | no (the host is Python or Rust; the WebView is Qt WebEngine or the system WebView) | yes | no (system WebView) | no |
| Two-way calls | built in (host ↔ JS, same semantics on all three hosts) | roll your own IPC | commands/events | mostly one-way |
| Bundle size | large on the PySide6 host (≈220 MB with Qt) | large | small | medium |

Each host trades differently — see the [host capability matrix](/en/guide/hosts): PySide6 has the fullest
capabilities, pywebview keeps Python with a system WebView, Tauri gives you a Rust host with the smallest bundle.
If your logic is all JS, go straight to [Electron](https://www.electronjs.org/).

## When not to use it

- All logic is JS/TS: use Electron.
- You only need a read-only page: a static site is enough.
- Bundle size is the hard constraint: use the Tauri host, or plain Tauri.

## Next

Fastest round-trip → [Quickstart](/en/guide/quickstart);
how messages travel → [Architecture](/en/guide/architecture);
real calls → [Live examples](/en/examples/call).
