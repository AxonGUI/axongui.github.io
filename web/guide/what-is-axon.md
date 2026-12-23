# 什么是 Axon？

**用宿主代码写后端，用 Web 写界面。**

Axon 是一个混合桌面框架：一个宿主进程负责逻辑（Python 或 Rust），一份网页负责界面，两边可以互相调用——
写起来跟调本地函数差不多：

::: code-group

```js [JS 调宿主]
const total = await Axon.Cart.total("CNY");
```

```python [宿主调 JS（Python）]
Axon("MainView").Chart.redraw([1, 2, 3])
```

```rust [宿主调 JS（Rust）]
use axon_controller::js;

js::call("MainView", "Chart.redraw", vec![serde_json::json!([1, 2, 3])], 5000)?;
```

:::

这里的「宿主」就是拥有窗口和逻辑的那个进程：Python 可以用 PySide6 或 pywebview 起窗口，Rust 可以用 Tauri 2 起窗口；对网页来说三者是同一套 API（差异见[宿主能力矩阵](/guide/hosts)）。

没有 IPC 协议要手写，没有 JSON 序列化要自己拼，也没有「前端构建产物怎么塞进窗口」这一层胶水。

## 它解决什么问题

三个最常见的起点：

- **想用 Python / Rust 的库，又不想用控件库摆界面。** 数据处理、文件、串口、模型、爬虫都在宿主里；
  界面想用 HTML/CSS 写，而不是控件布局。
- **想用 Web 生态，又不想多养一套 Node 运行时。** 宿主直接起窗口、读本地文件、开子进程；
  不需要 Electron 那种「主进程 + 渲染进程 + 打包器」三层结构。
- **要的只是一个窗口，不是浏览器。** 打包后是一个能双击运行的桌面程序，可以设图标、自定义窗口外观、
  放原生菜单，也可以把网页单独部署出去当说明书用（本站就是这样）。

窗口装好之后，真正要写的是「网页和宿主怎么说话」。Axon 把这一层做成了框架的默认能力：

- **两端互调像本地对象。** 网页里 `await Axon.Cart.total("CNY")` 调宿主的方法，宿主里
  `Axon("MainView").Chart.redraw([1, 2, 3])` 调网页的函数。方法、属性、事件、关键字参数、
  异常、超时都有对应语义；不用自己定义通道名、拼 JSON、写桥接代码。
- **跨窗口调用是内置的。** `AxonCross.web("charts").Series.reload()` 从一个窗口直接调另一个窗口的 JS，
  `AxonCross.broadcast(...)` 一次发给所有窗口，`emit` / `emitTo` 发跨窗口事件；
  窗口表由宿主维护，页面之间不用自己建通道。
- **传输优化是自动的。** 同一轮事件循环里的多个调用合成一条消息发出去；≥ 256 KB 的字符串自动 gzip
  （两端都支持时）；图片、PDF、视频这类大块数据走 `axon://` 资源 URL，由浏览器直接读，
  不进通道、不做 base64；Store 读的是本地缓存，只有写才发消息；窗口状态事件 60 ms 合并。
- **一份页面代码，四种宿主。** 同一份页面在 PySide6、pywebview、Tauri 2、MyGo 上语义一致；
  Python 控制器代码在 PySide6 与 pywebview 之间通用，Rust / Go 宿主分别用各自的 SDK，只有开窗口那几行不同。
  宿主能力差异由 `Axon.caps` 声明，见[宿主能力矩阵](/guide/hosts)。
- **进程外控制器。** 已有的 Node / Go / C# / Rust 服务包一层 SDK 就能被页面
  `await Axon.Echo.add(1, 2)` 调用；崩溃只影响在途请求，下一次调用自动重拉。
- **类型跟着接口走。** `axon-gui types` 从 Python 控制器生成前端 TypeScript 类型，
  从 JS 控制器生成 Python 桩。

## 它由什么组成

| 包 / 仓库 | 作用 | 装不装 |
| --- | --- | --- |
| [`axon-gui`](https://pypi.org/project/axon-gui/)（Python + npm） | 运行时：通道、`Axon` 语法糖、事件、Store、跨窗口（Python 与 JS 两份包） | 必须 |
| [`axon-shell`](https://github.com/AxonGUI/AxonShell) | 可选外观层：无边框窗口、拖拽/缩放命中、窗口控制、原生菜单 | 想要自绘标题栏时 |
| [`templates`](https://github.com/AxonGUI/templates) | 13 套起步模板：PySide6 / pywebview / Tauri 2 / MyGo 四个宿主，Vue 3 / React 19 / Angular 22 三种前端，外加 pywebview-vanilla | `axon-gui init` 取 Python 宿主模板；Tauri / MyGo 模板从仓库克隆 |

## 一次调用是怎么走的

以 `await Axon.Cart.total("CNY")` 为例：

1. JS 侧 `Axon.Cart.total("CNY")` 发出一个 `call`，带 `call_id`；
2. 经宿主通道进入宿主进程（PySide6 的 `QWebChannel` / pywebview 的 WebView 桥 / Tauri 的 IPC / MyGo 的页桥），按控制器名找到对象、按方法名找到函数；
3. 普通方法进线程池执行（Python 宿主的 `async def` 进独立的 asyncio 循环）；
4. 返回值（或异常）带着同一个 `call_id` 回到 JS，Promise resolve / reject。

细节（线程模型、属性为什么是惰性的、事件与 Store 各走哪条路）在[架构与消息流](/guide/architecture)。

## 同一次异步调用，各框架要写什么

「网页里 `await` 一个宿主方法、拿回结果」——同一件事，各框架的最小写法：

### 网页侧

::: code-group

```js [Axon]
const total = await Axon.Cart.total("CNY");
```

```js [Electron]
const total = await window.cart.total("CNY");   // preload 先 exposeInMainWorld("cart", …)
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
  channel.objects.cart.total("CNY", (total) => { /* 回调，不是 Promise */ });
});
```

:::

### 宿主侧

::: code-group

```python [Axon]
from axon import AxonController

@AxonController("Cart")
class Cart:
    def total(self, currency: str) -> float:
        return sum(price(row, currency) for row in rows)
```

```js [Electron]
// main.js —— 注册通道
ipcMain.handle("cart:total", async (_event, currency) => total(currency));
// preload.js —— 暴露给页面
contextBridge.exposeInMainWorld("cart", {
  total: (currency) => ipcRenderer.invoke("cart:total", currency),
});
```

```rust [Tauri]
#[tauri::command]
async fn cart_total(currency: String) -> Result<f64, String> {
    Ok(total(&currency))
}
// 注册进 invoke_handler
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

Electron / Tauri / pywebview / QWebChannel 都要在两侧各写一次名字、参数和桥接；Axon 的网页侧只有一句
`await`，宿主侧只有业务函数本身（Rust 宿主同理：`#[axon_controller::controller]` impl 里的
`#[axon]` 方法，网页侧写法不变）。

## 和 Electron / Tauri / pywebview 的区别

| | Axon | Electron | Tauri | pywebview |
| --- | --- | --- | --- | --- |
| 后端语言 | Python（PySide6 / pywebview 宿主）或 Rust（Tauri 宿主）| Node | Rust | Python |
| 界面 | 任何网页 | 任何网页 | 任何网页 | 任何网页 |
| 多一套运行时 | 否（宿主是 Python 或 Rust；WebView 用 Qt WebEngine 或系统 WebView）| 要 Node/Chromium | 否（用系统 WebView） | 否 |
| 双向调用 | 内置（宿主 ↔ JS 互相调，三宿主同语义）| IPC 自己封 | command / event 自己封 | 单向为主 |
| 跨窗口调用 | 内置（`AxonCross`：web / broadcast / emit）| 经主进程转发，自己封 | `emit` 事件广播可用；跨窗口直接调用自己封 | 无内置 |
| 传输优化 | 自动合批、大字符串 gzip、`axon://` 资源 URL、Store 本地读 | 自己处理 | 自己处理 | 自己处理 |
| 打包体积 | 按宿主：PySide6 大（带 Qt WebEngine）；pywebview 中（系统 WebView + Python 运行时）；Tauri 小（系统 WebView + Rust 二进制）| 大 | 小 | 中 |

宿主各有取舍，见[宿主能力矩阵](/guide/hosts)：要能力最全用 PySide6，要系统 WebView 但仍用 Python 用 pywebview，要 Rust 宿主、体积最小用 Tauri。
如果你的逻辑全在 JS 里，[Electron](https://www.electronjs.org/) 更直接。

## 什么时候不该用它

- 逻辑全在 JS/TS 里：直接用 Electron。
- 只需要一个只读网页：不需要框架，静态站点就够了。
- 对安装包体积敏感：选 Tauri 宿主，或直接用纯 Tauri。

## 接下来

想尽快看到一次往返 → [快速开始](/guide/quickstart)；
想先搞懂消息怎么走 → [架构与消息流](/guide/architecture)；
想看真实调用长什么样 → [可交互示例](/examples/call)。
