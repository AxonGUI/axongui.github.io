# Quickstart

An Axon app has two halves:

- **Host side**: opens the window, hosts the page, and exposes your code to it. Pick one of four hosts: **PySide6** (Qt WebEngine), **pywebview** (system WebView), **Tauri 2** (Rust host), or **MyGo** (Go host).
- **Web side**: an ordinary HTML / Vue page displayed in the window. All four hosts share the same front-end `Axon` API — **the page code is identical**.

Pick your host's tab for the host-side quickstart below (four tabs); the web side (shared by all hosts) follows the tabs. For what each host can do, see the [host capability matrix](/en/guide/hosts). New to Axon? Start with [What is Axon](/en/guide/what-is-axon).

## Pick a host

| Host | Window / WebView | Host-side code | Official templates |
| --- | --- | --- | --- |
| **PySide6** | Qt WebEngine | Python (`AxonGUI`) | `pyside6-vue` / `pyside6-react` / `pyside6-angular`, all support `--shell` |
| **pywebview** | system WebView (WebKitGTK / WKWebView / WebView2) | Python (`PyWebviewHost`) | `pywebview-vanilla` / `pywebview-vue` / `pywebview-react` / `pywebview-angular` |
| **Tauri 2** | system WebView (wry) | Rust (`axon-tauri-host`) | `tauri-vue` / `tauri-react` / `tauri-angular` |
| **MyGo** | system WebView (MyGo) | Go (`axon-mygo` host + `sdk/go`) | `mygo-vue` / `mygo-react` / `mygo-angular` |

- Need the **broadest capability set** (tray, `AxonMagicGUI` back to the Qt main thread, the frameless `axon-shell` chrome)? → PySide6.
- Need the **window to skip Qt WebEngine** (smaller, faster system WebView) but keep the host in Python? → pywebview (the aligned minimal set: no `tray`, no `window.drag` / `window.menu`, no `--shell`).
- Need a **Rust host** and the smallest footprint? → Tauri (the window is created by the host: no `window.multi`, no frameless; has `axon://` + Range and tray; `window_control` is a 9-op minimal set).
- Need a **Go host** with no Python or Rust runtime? → MyGo (Go 1.27+; MyGo drives the system WebView; has `window.control`, `window.screens`, `asset`, `scheme.range`, `codec`; no `window.multi`, frameless or tray).

## Prerequisites

| Need | When | Notes |
| --- | --- | --- |
| Python 3.12 / 3.13 / 3.14 / 3.15 | PySide6, pywebview | check with `python --version`. All four run real WebEngine in CI (metadata says `>=3.12,<3.16`, see [verification](/en/notes/verified)) |
| Node.js 20+ | all four hosts (template front-end builds); a plain HTML page does not need it | |
| Go 1.27+ | MyGo | check with `go version` (MyGo v0.11 requires it) |
| Rust toolchain (`rustup`) | Tauri | check with `cargo --version` |
| Linux system libraries | differs per host | each tab has its `apt-get` line (PySide6 needs `libxkbfile1`; pywebview needs the system WebKitGTK; Tauri needs `libwebkit2gtk-4.1-dev` etc.) |

Platforms: Windows 10/11 x64, Linux x64, macOS (arm64 and x86_64) — all four hosts are supported. Verification coverage differs: PySide6 has current-tier verifier readings on Linux and both macOS architectures (the Windows real-machine reading is still at the 37-case 5.8.6 tier); pywebview runs the full verifier on Linux / macOS arm64 and a packaged WebView2 window on Windows; Tauri runs the 53-case verifier on Linux and a window smoke on all three platforms; MyGo runs the 53-case verifier on Linux and a window smoke on all three platforms (Go 1.27+). All readings are in the [verification notes](/en/notes/verified).

The macOS docs client is not signed or notarized yet; before opening the client downloaded from [Releases](https://github.com/AxonGUI/axongui.github.io/releases/latest), clear the quarantine flag:

```bash
xattr -dr com.apple.quarantine AxonDocs
```

Apps you build yourself with `axon-gui` are not affected.

## Host side

<HostTabs>
<template #pyside6>

**Official templates (recommended).** The `init` command comes from `axon-gui` and must be callable from any directory — install it once in a standalone environment:

```bash [terminal]
uv tool install axon-gui      # or pipx install axon-gui / pip install --user axon-gui
```

Then generate the project (the three PySide6 templates; Vue 3 by default):

```bash [terminal]
axon-gui init myapp                 # Vue 3 + Vite (default)
axon-gui init myapp -t react        # React 19
axon-gui init myapp -t angular      # Angular 22
axon-gui init --list                # list all template ids
```

`init` vendors both runtimes (including the prebuilt `dist`) into `myapp/vendor/`, so the generated project no longer needs the `axon-gui` command, nor a clone of this repository.

Want the **frameless window with a self-drawn title bar** (the VSCode-style chrome)? Add `--shell` — it works with all three PySide6 templates:

```bash [terminal]
axon-gui init myapp --shell
```

It adds `axon-shell`, swaps `main.py` to `AxonShellWindow`, and ships a title bar marked with `data-axon-drag` plus the three window buttons. Restyle it freely; no Python changes needed.

What you get:

```text [generated layout]
myapp/
├── main.py                  # window entry point, local static server already wired
├── pyproject.toml           # depends on axon-gui (pointing at the vendored vendor/axon-py)
├── controller/
│   └── Greeter.py           # example controller: Axon.Greeter.greet("Axon") calls it
├── vendor/
│   ├── axon-py/             # Python runtime (travels with the project)
│   └── axon-core/           # web runtime (prebuilt dist)
└── web/
    └── src/components/JSCallPY.vue   # example component calling the controller above
```

Three commands to run it:

```bash [terminal]
cd myapp
uv sync                                  # Python deps (the vendored vendor/axon-py)
cd web && npm install && npm run build   # build the frontend (Angular outputs to dist/browser)
cd ../.. && python main.py
```

Click the button in the page: the Python console prints `-----JSCallPYController-onCall- count 1-----` and the page shows the text Python returned. While working on the frontend, use Vite's HMR instead of rebuilding:

```bash [terminal]
cd web && npm run dev       # port 5173
WEB_ENV=dev python main.py  # the window connects to 5173
```

**Hand-wired minimal project** (no template): `pip install "axon-gui[qt]"` installs PySide6 and the `axon` package (the base `pip install axon-gui` no longer pulls Qt); on Linux also run `sudo apt-get install -y libxkbfile1` (Qt WebEngine runtime). Put this `main.py` next to the `index.html` from the web-side section:

```python [main.py]
import sys
from pathlib import Path

from PySide6.QtWidgets import QApplication

from axon import AxonController
from axon.hosts.pyside6 import AxonGUI

HERE = Path(__file__).resolve().parent

@AxonController("MainView")          # register for the window named MainView
class Greeter:
    def greet(self, name: str) -> str:   # plain method; the return value goes back to JS
        return f"Hello, {name}!"

def main() -> int:
    app = QApplication(sys.argv)
    view = AxonGUI("MainView", (HERE / "index.html").as_uri())
    view.resize(900, 600)
    view.show()
    return app.exec()

if __name__ == "__main__":
    raise SystemExit(main())
```

Only three lines matter: `@AxonController("MainView")` registers the class for this window, `AxonGUI("MainView", url)` creates the window, and methods are written as usual. Run it with `python main.py`.

</template>
<template #pywebview>

**Official templates (recommended).** First install `axon-gui` (the `init` command lives there; standalone environment, install once):

```bash [terminal]
uv tool install axon-gui      # or pipx install axon-gui / pip install --user axon-gui
```

pywebview has four templates (the window is opened by the system WebView, never through Qt WebEngine):

```bash [terminal]
axon-gui init myapp -t pywebview             # vanilla TS + Vite (no framework)
axon-gui init myapp -t pywebview-vue         # Vue 3
axon-gui init myapp -t pywebview-react       # React 19
axon-gui init myapp -t pywebview-angular     # Angular 22
axon-gui init --list                         # list all template ids
```

On Linux, install the system WebKitGTK and PyGObject first (`pywebview` opens windows through them):

```bash [terminal]
sudo apt-get install -y python3-gi gir1.2-webkit2-4.1
```

`init` vendors the Python and web runtimes into `myapp/vendor/` and adds `pywebview>=6.2` to `pyproject.toml`. The layout matches the PySide6 templates (`main.py` / `controller/` / `web/` / `vendor/`); only `main.py` uses `PyWebviewHost`, and there is no `--shell` (the window already is the system WebView — no `axon-shell` form):

```python [main.py]
import webview

from axon.hosts.pywebview import PyWebviewHost

import controller  # ensure the decorators run and register @AxonController

def create_host() -> PyWebviewHost:
    host = PyWebviewHost()
    host.register_controller(controller.Greeter())
    return host

def main() -> int:
    url = ...  # local static server address, already wired in the template
    host = create_host()
    host.open_window("MainView", url, {"frameless": False})
    webview.start(debug=False)
    return 0
```

Three commands to run it:

```bash [terminal]
cd myapp
uv sync                                      # installs axon-gui[webview] and pywebview>=6.2
cd web && npm install && npm run build       # build the frontend
cd ../.. && python main.py
```

While working on the frontend, use Vite's HMR:

```bash [terminal]
cd web && npm run dev       # port 5173
WEB_ENV=dev python main.py  # the window connects to 5173
```

**Hand-wired minimal project**: `pip install "axon-gui[webview]"` plus the Linux system packages above. `main.py` uses `PyWebviewHost` instead of `AxonGUI`; the web-side `index.html` is exactly the same as for the other hosts:

```python [main.py]
import functools
import http.server
import threading
from pathlib import Path

import webview

from axon import AxonController
from axon.hosts.pywebview import PyWebviewHost

HERE = Path(__file__).resolve().parent

@AxonController("MainView")
class Greeter:
    def greet(self, name: str) -> str:
        return f"Hello, {name}!"

def main() -> int:
    httpd = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0),
        functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(HERE)),
    )
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    host = PyWebviewHost()
    host.register_controller(Greeter())
    host.open_window("MainView", f"http://127.0.0.1:{httpd.server_address[1]}/index.html")
    webview.start()
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
```

Run it with `python main.py`. Since 6.0.20 the base `axon-gui` package no longer depends on PySide6; the pywebview host installs with `pip install "axon-gui[webview]"`, and its window and WebView do not go through Qt WebEngine.

</template>
<template #tauri>

A Tauri 2 host is a Rust process (`axon-tauri-host`); controllers are written in `src-tauri/` with `#[axon_controller::controller]`. `axon-gui init` currently generates Python-host projects only; the Tauri templates live in [AxonGUI/templates](https://github.com/AxonGUI/templates) — clone it and use them from there:

```bash [terminal]
git clone https://github.com/AxonGUI/templates.git
cd templates/tauri-vue        # or tauri-react / tauri-angular
```

You need a Rust toolchain (`rustup`) and the platform build dependencies. On Linux (Ubuntu):

```bash [terminal]
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev \
  libappindicator3-dev librsvg2-dev patchelf
```

The entry point of all three templates is `src-tauri/src/main.rs`:

```rust [main.rs]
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

`src-tauri/Cargo.toml` pulls `axon-tauri-host` and `axon-controller` from git (the templates pin the framework tag):

```toml [Cargo.toml]
[dependencies]
axon-tauri-host = { git = "https://github.com/AxonGUI/Axon", tag = "v7.0.0", package = "axon-tauri-host" }
axon-controller = { git = "https://github.com/AxonGUI/Axon", tag = "v7.0.0", package = "axon-controller" }
```

Build the frontend, then run the Rust host (the first run downloads and compiles Tauri dependencies):

```bash [terminal]
cd web && npm install && npm run build
cd ../src-tauri && cargo run --release
```

Note: Rust controller methods are synchronous (each call runs on a host worker thread, never blocking the page); `async fn` controller methods are not supported by the Rust SDK yet. Controllers in Node / Go / C# can run out-of-process — see [multi-language controllers](/en/guide/remote-controllers); the Rust controller macro is documented in [Rust controllers](/en/guide/controllers/rust).

</template>
<template #mygo>

A MyGo host is a Go process (`hosts/go/mygo`); controllers are written in Go in `host/main.go`. `axon-gui init` currently generates Python-host projects only; the MyGo templates live in [AxonGUI/templates](https://github.com/AxonGUI/templates) — clone it and use them from there:

```bash [terminal]
git clone https://github.com/AxonGUI/templates.git
cd templates/mygo-vue        # or mygo-react / mygo-angular
```

You need Go 1.27+ and the platform WebView dependencies. On Linux (Ubuntu):

```bash [terminal]
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev
```

The entry point of all three templates is `host/main.go`:

```go [main.go]
package main

import (
	"github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

type Greeter struct{}

func (g *Greeter) Greet(name string) string { return "Hello, " + name + "!" }
func (g *Greeter) Add(a, b int) int         { return a + b }

func main() {
	host := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Greeter{})
	if err := host.JSInstall(); err != nil { panic(err) }
	mygo.App.WhenReady(func() {
		host.OpenWindow(host.MainLabel(), mygo.WindowOptions{
			Title: "Axon MyGo", URL: host.DefaultPage(), Width: 900, Height: 600,
		})
	})
	mygo.App.Run()
}
```

`host/go.mod` pulls the host and Go SDK from module tags:

```go [go.mod]
require (
	github.com/AxonGUI/Axon/hosts/go/mygo v0.1.0
	github.com/AxonGUI/Axon/sdk/go v0.3.0
	github.com/egoist/mygo v0.11.1
)
```

Build the frontend, then run the Go host:

```bash [terminal]
cd web && npm install && npm run build
cd ../host && go run .
```

Note: Go controller methods are called from the page as `await Axon.Greeter.greet("Axon")`; see [Go controllers](/en/guide/controllers/go) for the rules, and the [host capability matrix](/en/guide/hosts) for MyGo capabilities and platform coverage.

</template>
</HostTabs>

## Web side

All four hosts use the same `Axon` front-end API: after the `await AxonInit()` handshake, `await Axon.<Controller>.<method>(...)` calls host-side code. The page never needs to know which host opened the window. Minimal example (sits next to the host entry from any host tab as `index.html`; with a bundler replace `window.axon` by `import { Axon, AxonInit } from "axon-gui"`):

```html [index.html]
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Hello Axon</title></head>
  <body>
    <h1>Hello Axon</h1>
    <button id="run">Call the host</button>
    <pre id="out"></pre>

    <script src="./node_modules/axon-gui/dist/axon.umd.cjs"></script>
    <script>
      const { Axon, AxonInit } = window.axon;

      // connect once at startup (a plain <script> has no top-level await, so wrap it)
      (async () => {
        const status = await AxonInit();
        console.log("connected:", status.connected);
      })();

      document.getElementById("run").addEventListener("click", async () => {
        // one line calls Greeter.greet on the host; identical on all four hosts
        document.getElementById("out").textContent = await Axon.Greeter.greet("Axon");
      });
    </script>
  </body>
</html>
```

Click "Call the host" and the page shows `Hello, Axon!` — that sentence was computed by your host code and sent back. Every example after this ([calling host methods](/en/examples/call), [properties](/en/examples/property), …) shows web-side code that is shared by all hosts; host-side code can be switched with the **Python / Rust** tabs at the top of the page.

::: tip With a bundler (Vite / webpack)
Change the script to `import { Axon, AxonInit } from "axon-gui";` — that is what the official templates use.
:::

## Next

- [Calling host methods (Python / Rust)](/en/examples/call): arguments, keyword arguments, timeouts, exceptions
- [Reading & writing properties](/en/examples/property): how properties sync both ways
- [Calling JS from the host](/en/examples/py-to-js): the opposite direction
- [Events](/en/examples/event): notifications without a return value
- [Host capability matrix](/en/guide/hosts): what each host supports
- [Architecture & message flow](/en/guide/architecture): what a call actually goes through
