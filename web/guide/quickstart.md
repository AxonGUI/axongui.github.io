# 快速开始

一个 Axon 应用由两部分组成：

- **宿主侧**：打开窗口、承载页面，并让页面调得到你的代码。四种宿主任选一个：**PySide6**（Qt WebEngine）、**pywebview**（系统 WebView）、**Tauri 2**（Rust 宿主）、**MyGo**（Go 宿主）。
- **网页侧**：一个普通 HTML / Vue 页面，放在窗口里显示。四种宿主共用同一套前端 `Axon` API，**页面代码完全一样**。

选一个宿主看它那侧的快速开始（下面四个页签）；「网页侧」是公共的，在页签后面。各宿主能力的差别见[宿主能力矩阵](/guide/hosts)。还没弄清 Axon 是什么？先看[什么是 Axon](/guide/what-is-axon)。

## 选宿主

| 宿主 | 窗口 / WebView | 宿主侧代码 | 官方模板 |
| --- | --- | --- | --- |
| **PySide6** | Qt WebEngine | Python（`AxonGUI`） | `pyside6-vue` / `pyside6-react` / `pyside6-angular`，都支持 `--shell` |
| **pywebview** | 系统 WebView（WebKitGTK / WKWebView / WebView2） | Python（`PyWebviewHost`） | `pywebview-vanilla` / `pywebview-vue` / `pywebview-react` / `pywebview-angular` |
| **Tauri 2** | 系统 WebView（wry） | Rust（`axon-tauri-host`） | `tauri-vue` / `tauri-react` / `tauri-angular` |
| **MyGo** | 系统 WebView（MyGo） | Go（`axon-mygo` 宿主 + `sdk/go`） | `mygo-vue` / `mygo-react` / `mygo-angular` |

- 要**最全能力**（托盘、`AxonMagicGUI` 回 Qt 主线程、无边框壳 `axon-shell`）→ PySide6。
- 要**窗口不经过 Qt WebEngine**（系统 WebView 更轻）但宿主仍用 Python → pywebview（能力是三方对齐后的最小集：没有 `tray`、`window.drag`/`window.menu`，也没有 `--shell`）。
- 要**宿主用 Rust**、体积最小 → Tauri（窗口由宿主创建，没有 `window.multi` / 无边框；有 `axon://` + Range 与托盘；`window_control` 是 9 种操作的最小集）。
- 要**宿主用 Go**、不依赖 Python 或 Rust → MyGo（Go 1.27+；窗口由 MyGo 驱动系统 WebView；有 `window.control`、`window.screens`、`asset`、`scheme.range`、`codec`，没有 `window.multi` / 无边框 / 托盘）。

## 前置条件

| 需要 | 什么时候 | 说明 |
| --- | --- | --- |
| Python 3.12 / 3.13 / 3.14 / 3.15 | PySide6、pywebview | `python --version` 确认。四个版本都在 CI 里跑真 WebEngine（元数据写 `>=3.12,<3.16`，见[验证记录](/notes/verified)） |
| Node.js 20+ | 四种宿主（模板前端构建）；纯 HTML 页面不需要 | |
| Go 1.27+ | MyGo | `go version` 确认（MyGo v0.11 的约束） |
| Rust 工具链（`rustup`） | Tauri | `cargo --version` 确认 |
| Linux 系统库 | 每种宿主不同 | 各自页签里给了 `apt-get` 行（PySide6 要 `libxkbfile1`；pywebview 要系统 WebKitGTK；Tauri 要 `libwebkit2gtk-4.1-dev` 等） |

平台支持：Windows 10/11 x64、Linux x64、macOS（arm64 与 x86_64）四种宿主都支持。验证范围各不同：PySide6 在 Linux 与 macOS 两架构有当前档验证台读数（Windows 真机读数停在 5.8.6 的 37 条档）；pywebview 在 Linux / macOS arm64 跑完整验证台、Windows 跑打包后的 WebView2 窗口；Tauri 在 Linux 跑 53 条验证台、三平台跑开窗冒烟；MyGo 在 Linux 跑 53 条验证台、三平台跑开窗冒烟（Go 1.27+）。全部读数见[验证记录](/notes/verified)。

macOS 上文档站客户端还没有签名/公证，从 [Releases](https://github.com/AxonGUI/axongui.github.io/releases/latest) 下载后第一次打开前要去掉隔离标记：

```bash
xattr -dr com.apple.quarantine AxonDocs
```

自己用 `axon-gui` 写的应用不受这个影响。

## 宿主侧

<HostTabs>
<template #pyside6>

**官方模板（推荐）**。`init` 这个命令来自 `axon-gui`，要能在任意目录里调用——先把它装在独立环境里（装一次）：

```bash [终端]
uv tool install axon-gui      # 或 pipx install axon-gui / pip install --user axon-gui
```

然后生成项目（PySide6 的三套模板，默认 Vue 3）：

```bash [终端]
axon-gui init myapp                 # Vue 3 + Vite（默认）
axon-gui init myapp -t react        # React 19
axon-gui init myapp -t angular      # Angular 22
axon-gui init --list                # 看看全部模板 id
```

`init` 会把 Python 运行时和网页运行时（含预构建的 `dist`）一起 vendor 进 `myapp/vendor/`，所以生成出来的项目不再需要 `axon-gui` 命令，也不依赖你 clone 过本仓库。

想直接要**无边框窗口 + 自绘标题栏**（VSCode 那种顶栏），生成时加上 `--shell`，三套 PySide6 模板都可用：

```bash [终端]
axon-gui init myapp --shell
```

它会额外装 `axon-shell`、把 `main.py` 换成 `AxonShellWindow`，并在模板里放一条带 `data-axon-drag` 的顶栏和三个窗口按钮——样式随你改，Python 侧不用动。

生成的结构：

```text [生成的结构]
myapp/
├── main.py                  # 窗口入口，已经接好本地静态服务
├── pyproject.toml           # 依赖 axon-gui（指向项目内的 vendor/axon-py）
├── controller/
│   └── Greeter.py           # 一个示例控制器：Axon.Greeter.greet("Axon") 调它
├── vendor/
│   ├── axon-py/             # Python 运行时（随项目走）
│   └── axon-core/           # 网页运行时（预构建的 dist）
└── web/
    └── src/components/JSCallPY.vue   # 一个示例组件：调用上面的控制器
```

三步跑起来：

```bash [终端]
cd myapp
uv sync                            # 装 Python 依赖（装的是项目里自带的 vendor/axon-py）
cd web && npm install && npm run build   # 构建前端（Angular 产物在 dist/browser）
cd ../.. && python main.py
```

点页面上的按钮，Python 控制台打印 `-----JSCallPYController-onCall- count 1-----`，页面上显示 Python 返回的文字。开发前端时不用每次构建，用 Vite 热更新：

```bash [终端]
cd web && npm run dev       # 5173 端口
WEB_ENV=dev python main.py  # 窗口直接连 5173
```

**手写最小项目**（不走模板）：`pip install "axon-gui[qt]"` 会装好 PySide6 和 `axon` 包（基础包 `pip install axon-gui` 不再拉 Qt）；Linux 还需要 `sudo apt-get install -y libxkbfile1`（Qt WebEngine 运行时）。`main.py` 见下，和网页侧 `index.html` 放同一目录：

```python [main.py]
import sys
from pathlib import Path

from PySide6.QtWidgets import QApplication

from axon import AxonController
from axon.hosts.pyside6 import AxonGUI

HERE = Path(__file__).resolve().parent

@AxonController("MainView")          # 注册给名为 MainView 的窗口
class Greeter:
    def greet(self, name: str) -> str:   # 普通方法，返回值会自动回到 JS
        return f"你好, {name}!"

def main() -> int:
    app = QApplication(sys.argv)
    view = AxonGUI("MainView", (HERE / "index.html").as_uri())
    view.resize(900, 600)
    view.show()
    return app.exec()

if __name__ == "__main__":
    raise SystemExit(main())
```

关键只有三行：`@AxonController("MainView")` 把类注册给这个窗口、`AxonGUI("MainView", url)` 创建窗口、方法照常写。写好后 `python main.py`。

</template>
<template #pywebview>

**官方模板（推荐）**。先装 `axon-gui`（`init` 命令来自它，装在独立环境里，装一次）：

```bash [终端]
uv tool install axon-gui      # 或 pipx install axon-gui / pip install --user axon-gui
```

pywebview 的四套模板（窗口由系统 WebView 打开，不经过 Qt WebEngine）：

```bash [终端]
axon-gui init myapp -t pywebview             # 原生 TS + Vite（不挑框架）
axon-gui init myapp -t pywebview-vue         # Vue 3
axon-gui init myapp -t pywebview-react       # React 19
axon-gui init myapp -t pywebview-angular     # Angular 22
axon-gui init --list                         # 看看全部模板 id
```

Linux 上先装系统 WebKitGTK 和 PyGObject（`pywebview` 靠它们开窗）：

```bash [终端]
sudo apt-get install -y python3-gi gir1.2-webkit2-4.1
```

`init` 会把 Python 运行时、网页运行时一起 vendor 进 `myapp/vendor/`，并在 `pyproject.toml` 里加 `pywebview>=6.2`。生成的结构和 PySide6 模板一样（`main.py` / `controller/` / `web/` / `vendor/`），只是 `main.py` 用的是 `PyWebviewHost`、没有 `--shell`（它的窗口本来就是系统 WebView，没有 `axon-shell` 形态）：

```python [main.py]
import webview

from axon.hosts.pywebview import PyWebviewHost

import controller  # 确保装饰器执行，把 @AxonController 注册进来

def create_host() -> PyWebviewHost:
    host = PyWebviewHost()
    host.register_controller(controller.Greeter())
    return host

def main() -> int:
    url = ...  # 本地静态服务的地址，模板里已接好
    host = create_host()
    host.open_window("MainView", url, {"frameless": False})
    webview.start(debug=False)
    return 0
```

三步跑起来：

```bash [终端]
cd myapp
uv sync                                      # 同时装 axon-gui[webview] 与 pywebview>=6.2
cd web && npm install && npm run build       # 构建前端
cd ../.. && python main.py
```

开发前端时用 Vite 热更新：

```bash [终端]
cd web && npm run dev       # 5173 端口
WEB_ENV=dev python main.py  # 窗口直接连 5173
```

**手写最小项目**：装 `pip install "axon-gui[webview]"`，再装上面的 Linux 系统依赖。`main.py` 用 `PyWebviewHost` 替代 `AxonGUI`，页面 `index.html` 和另外两个宿主完全一样：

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
        return f"你好, {name}!"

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

写好后 `python main.py`。`axon-gui` 基础包从 6.0.20 起不再依赖 PySide6；pywebview 宿主用 `pip install "axon-gui[webview]"`，窗口和 WebView 不经过 Qt WebEngine。

</template>
<template #tauri>

Tauri 2 的宿主是 Rust 进程（`axon-tauri-host`），控制器用 `#[axon_controller::controller]` 写在 `src-tauri/` 里。`axon-gui init` 目前只生成 Python 宿主的项目；Tauri 模板在 [AxonGUI/templates](https://github.com/AxonGUI/templates) 里，直接克隆取用：

```bash [终端]
git clone https://github.com/AxonGUI/templates.git
cd templates/tauri-vue        # 或 tauri-react / tauri-angular
```

需要 Rust 工具链（`rustup`）和平台构建依赖。Linux（Ubuntu）上：

```bash [终端]
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev \
  libappindicator3-dev librsvg2-dev patchelf
```

三个模板的入口都是 `src-tauri/src/main.rs`：

```rust [main.rs]
use std::path::PathBuf;

use axon_tauri_host::builder;

struct Greeter;

#[axon_controller::controller]
impl Greeter {
    #[axon]
    fn greet(&self, name: String) -> String {
        format!("你好，{name}！")
    }
}

fn main() {
    let web_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../web/dist");
    builder(vec![Box::new(Greeter)], web_root)
        .run(tauri::generate_context!())
        .expect("Tauri 启动失败");
}
```

`src-tauri/Cargo.toml` 从 git 依赖 `axon-tauri-host` 和 `axon-controller`（模板钉在框架 tag 上）：

```toml [Cargo.toml]
[dependencies]
axon-tauri-host = { git = "https://github.com/AxonGUI/Axon", tag = "v7.1.0", package = "axon-tauri-host" }
axon-controller = { git = "https://github.com/AxonGUI/Axon", tag = "v7.1.0", package = "axon-controller" }
```

构建前端、再跑 Rust 宿主（第一次会下载并编译 Tauri 依赖）：

```bash [终端]
cd web && npm install && npm run build
cd ../src-tauri && cargo run --release
```

说明：Rust 侧控制器方法都是同步方法（每个调用在宿主的工作线程里执行，不阻塞页面）；`async fn` 控制器方法 Rust SDK 暂不支持。其他语言（Node / Go / C#）的控制器可以走进程外 SDK，见[多语言控制器](/guide/remote-controllers)；Rust 的控制器宏也见于[Rust 控制器](/guide/controllers/rust)。

</template>
<template #mygo>

MyGo 的宿主是 Go 进程（`hosts/go/mygo`），控制器用 Go 写在 `host/main.go` 里。`axon-gui init` 目前只生成 Python 宿主的项目；MyGo 模板在 [AxonGUI/templates](https://github.com/AxonGUI/templates) 里，直接克隆取用：

```bash [终端]
git clone https://github.com/AxonGUI/templates.git
cd templates/mygo-vue        # 或 mygo-react / mygo-angular
```

需要 Go 1.27+ 和平台 WebView 依赖。Linux（Ubuntu）上：

```bash [终端]
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev
```

三个模板的入口都是 `host/main.go`：

```go [main.go]
package main

import (
	"github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

type Greeter struct{}

func (g *Greeter) Greet(name string) string { return "你好，" + name + "！" }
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

`host/go.mod` 从模块标签依赖宿主与 Go SDK：

```go [go.mod]
require (
	github.com/AxonGUI/Axon/hosts/go/mygo v0.1.0
	github.com/AxonGUI/Axon/sdk/go v0.3.0
	github.com/egoist/mygo v0.11.1
)
```

构建前端、再跑 Go 宿主：

```bash [终端]
cd web && npm install && npm run build
cd ../host && go run .
```

说明：Go 控制器方法在前端可 `await Axon.Greeter.greet("Axon")` 直接调用，规则见 [Go 控制器](/guide/controllers/go)；MyGo 宿主能力与平台范围见[宿主能力矩阵](/guide/hosts)。

</template>
</HostTabs>

## 网页侧

四种宿主用的是同一套 `Axon` 前端 API：`await AxonInit()` 握手之后，`await Axon.<控制器>.<方法>(...)` 就调到宿主侧代码。网页侧不需要知道窗口是谁开的。最小示例（和四个宿主页签里的宿主入口配套，放同一目录的 `index.html`，经过打包器时把 `window.axon` 换成 `import { Axon, AxonInit } from "axon-gui"`）：

```html [index.html]
<!doctype html>
<html lang="zh-CN">
  <head><meta charset="utf-8" /><title>Hello Axon</title></head>
  <body>
    <h1>Hello Axon</h1>
    <button id="run">调用宿主</button>
    <pre id="out"></pre>

    <script src="./node_modules/axon-gui/dist/axon.umd.cjs"></script>
    <script>
      const { Axon, AxonInit } = window.axon;

      // 启动时连一次通道（普通 <script> 里没有顶层 await，包一层 async 函数）
      (async () => {
        const status = await AxonInit();
        console.log("connected:", status.connected);
      })();

      document.getElementById("run").addEventListener("click", async () => {
        // 这一行就调到宿主侧的 Greeter.greet；四种宿主写法相同
        document.getElementById("out").textContent = await Axon.Greeter.greet("Axon");
      });
    </script>
  </body>
</html>
```

窗口里点一下「调用宿主」，页面上出现 `你好, Axon!` —— 这句话是你的宿主代码算完传回来的。之后所有示例（[调用宿主方法](/examples/call)、[属性](/examples/property)等到）里，网页侧代码四种宿主通用；宿主侧代码可以用页面顶部的 **Python / Rust** 页签切换，Go 宿主见 [Go 控制器](/guide/controllers/go)。

::: tip 用打包器（Vite / webpack）时
页面里改成 `import { Axon, AxonInit } from "axon-gui";` 即可。官方模板都是这么写的。
:::

## 下一步

- [调用宿主方法（Python / Rust）](/examples/call)：参数、关键字参数、超时、异常
- [读写属性](/examples/property)：属性怎么双向同步
- [从宿主调 JS](/examples/py-to-js)：反方向的调用
- [事件](/examples/event)：不等返回值的那种通知
- [宿主能力矩阵](/guide/hosts)：四种宿主各自支持什么
- [架构与消息流](/guide/architecture)：一次调用到底经过了什么
