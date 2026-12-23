# Frameless window & custom title bar

By default Axon uses the native window: the title bar, minimize/maximize/close are all drawn by the operating system.

If you want the VSCode-style "the whole surface is mine" look, you need three things a **web page cannot** do:

1. drop the OS title bar (a frameless window);
2. keep dragging, double-click maximize, edge snapping and border resizing **working** — on Windows that means answering `WM_NCHITTEST`;
3. control the window: minimize / maximize / close / always-on-top / resize, and know when its state changes.

The optional **axon-shell** package provides exactly those three. It ships **no UI at all**: no title bar, no menus, no button styles, not a single line of CSS — how your title bar looks is your own code. It is also unrelated to how the channel works, which is why it lives in its own repository.

Both packages are on PyPI:

```bash
pip install "axon-gui[qt]"   # the framework + Qt host
pip install axon-shell       # optional: the chrome layer (pulls axon-gui[qt]>=7.0.0)
```

If `python -c "import axon, axon_shell"` works, you are done.

## Host side: swap the window class

<HostTabs>
<template #pyside6>

```python
import sys

from PySide6.QtWidgets import QApplication

from axon import AxonController
from axon.hosts.pyside6 import AxonMagicGUI
from axon_shell import AxonShellWindow

WEB = "MainView"


@AxonController(WEB, id="App")
class App:
    def hello(self, name: str) -> str:
        return f"hello, {name}"


def main() -> int:
    app = QApplication(sys.argv[:1])
    AxonMagicGUI()                      # the runner AxonShellWindow relies on
    view = AxonShellWindow(WEB, "http://127.0.0.1:5173/", title="My App")
    view.show()
    return app.exec()


raise SystemExit(main())
```

`AxonShellWindow` is an `AxonGUI` subclass: frameless, themed icon, initial size clamped to 94% of the available screen and centred, plus a registered `Axon.Window` controller. `ShellWindow(host, web_name, url, …)` (0.5) is the host-agnostic entry: it depends only on the host contract's shell primitives (`window_control` / `window_state` / host events) — pass `Pyside6Host()`. `AxonShellWindow` stays as the Qt compatibility entry (same signature; since 0.5 `WindowBridge` is no longer exported). This host has 27 `window_control` operations plus `window.drag` / `window.menu`.

</template>
<template #pywebview>

```python
from axon.hosts.pywebview import PyWebviewHost
from axon_shell import ShellWindow

host = PyWebviewHost()
win = ShellWindow(host, "MainView", "http://127.0.0.1:5173/", title="My App")
host.start(gui=None)
```

On pywebview `ShellWindow` depends only on the host primitives: 24 `window_control` operations, `window_state` and the `windowState` / `windowCloseRequested` / `windowClosed` events, and frameless windows (`window.frameless`); `window.drag` / `window.menu` / `tray` are not declared (dragging uses the `shell.js` JS fallback). `AxonShellWindow` is the Qt compatibility entry and cannot be used with pywebview.

</template>
<template #tauri>

AxonShell is a Python package and cannot be loaded by the Tauri host; the host side has only 9 `window_control` operations and `window.screens`, and does not declare `window.frameless` / `window.drag` / `window.menu`, so you cannot reproduce this page's AxonShell title bar directly. Use Tauri's own window API on the page side.

</template>
<template #mygo>

AxonShell is a Python package and cannot be loaded by the MyGo host; the host side has only 9 `window_control` operations and `window.screens`, and does not declare `window.frameless` / `window.drag` / `window.menu`, so you cannot reproduce this page's AxonShell title bar directly. Set the window appearance with `mygo.WindowOptions` when opening the window.

</template>
</HostTabs>

## Page side: write your own title bar

The package's `shell.js` does three things only: report `data-axon-drag` regions to the host, wire `data-axon-window` buttons, and forward window-state events.

```html
<script src="/vendor/axon.umd.cjs"></script>
<script src="/axon-shell/shell.js"></script>

<header class="my-titlebar" data-axon-drag>
  <span class="brand">My App</span>
  <button data-axon-window="min" title="Minimize">–</button>
  <button data-axon-window="max" title="Maximize">□</button>
  <button data-axon-window="close" title="Close">×</button>
</header>

<script type="module">
  import { AxonInit } from "axon-gui";

  await AxonInit();
  window.AxonShell.init();

  window.AxonShell.window.onState((s) => {
    document.documentElement.dataset.maximized = String(s.maximized);
  });
</script>
```

Serve `shell.js` from the package:

```python
from axon_shell import assets_dir

print(assets_dir())   # .../axon_shell/assets
```

Buttons, inputs and links inside `data-axon-drag` are automatically excluded from the drag region; add `data-axon-no-drag` to exclude anything else.

## The primitives

| Name | What it does |
| --- | --- |
| `AxonShellWindow(...)` | frameless window + `Axon.Window` controller + icon + initial size that fits the screen (PySide6 hosts only) |
| `ShellWindow(host, ...)` | host-agnostic window shell (0.5): only the `host` shell primitives, registers `Axon.Window` the same way |
| `Axon.Window` | window buttons (`minimize` `maximize` `restore` `toggleMaximize` `toggleFullScreen` `close`), visibility (`show` `hide` `activate` `isVisible` `flash`), appearance (`setTitle` `setAlwaysOnTop` `setOpacity` `setSkipTaskbar`), size (`setMinimumSize` `setMaximumSize` `setResizable` `resizeTo`), position (`moveTo` `moveBy` `setBounds` `center` `beginSystemMove`), queries (`state` `frame` `isMaximized` `platform`), screens (`screens` `currentScreen`), menus (`popupMenu` `closeMenu` `systemMenu`), drag regions (`setDragRegions`) |
| `window:state` event | position / size / maximized / fullscreen / focus changed (coalesced at 60 ms); fields include `visible focused alwaysOnTop resizable` |
| `window:closerequest` event | Emitted before closing when `onCloseRequest()` is registered; call `confirmClose()` to proceed |
| `window:menu` event | a native menu item was chosen: `{requestId, id}` |
| `AxonShell.init()` | wire `data-axon-drag`, `data-axon-window` and the two events above |
| `AxonShell.drag.refresh()` | re-report drag regions after a layout change |
| `AxonShell.menu.native(spec)` | ask the host for a native menu (available when the host declares `window.menu`; `{id,label,shortcut?,kind?:separator/check/radio,checked?,disabled?,items?}`) |

You can skip `shell.js` entirely and call `Axon.Window` directly — it is just a controller:

```js
await Axon.Window.resizeTo(1200, 800);
const frame = await Axon.Window.frame();
```

## How each host moves the window

<HostTabs>
<template #pyside6>

- **Windows**: Python answers `WM_NCHITTEST` — reported regions become `HTCAPTION`, 6 px borders become `HTLEFT/HTRIGHT/HTTOP/...`. Dragging, double-click maximize, snapping and resizing are all OS behaviour, with no JS-driven lag.
- **Linux / macOS**: `startSystemMove()` first; when unsupported, `shell.js` falls back to pointer deltas + `moveTo/resizeTo`, with eight invisible resize hot zones.

</template>
<template #pywebview>

Frameless windows use pywebview's native option; `shell.js` reports drag regions and drags/resizes with pointer deltas + `moveTo/resizeTo` (the host does not declare `window.drag`).

</template>
<template #tauri>

The host has no frameless / drag-region primitives; set window appearance with Tauri's own window config.

</template>
<template #mygo>

The host has no frameless / drag-region primitives; set window appearance with `mygo.WindowOptions` when opening the window.

</template>
</HostTabs>

So you only mark the drag regions; you never write `-webkit-app-region` (no host understands it anyway).

## Minimal example

`examples/basic` in the repository is one draggable bar, three window buttons and three demo buttons.

```bash
cd examples/basic
python main.py             # needs npm install axon-gui first, or set AXON_BUNDLE
python main.py --smoke     # headless self-check
python ../../tests/verify.py
```

Repository: <https://github.com/AxonGUI/AxonShell>
