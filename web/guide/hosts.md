# 宿主能力矩阵

Axon 分两层：

- **语义层**（调用、属性、事件、编解码、控制器、Store、跨窗口）在所有宿主上完全一致，**不进 `Axon.caps`**——同一份前端代码不需要按宿主判断这些。
- **窗口与资源能力**因宿主而异，前端读 `Axon.caps` 决定用哪种实现或降级。

## 四套宿主

| 宿主 | 安装 | 说明 |
| --- | --- | --- |
| Qt（默认）| `pip install "axon-gui[qt]"` | PySide6 + QWebEngine；`axon://` 资源、崩溃诊断齐全 |
| pywebview | `pip install "axon-gui[webview]"` | 系统 WebView（WebKitGTK / WebView2 / WKWebView）；启动快、体积小、可无边框 |
| Tauri 2（实验） | 仓库自带 `hosts/rust/tauri`，`cargo build --release` | Rust 宿主；三平台 WebView，`.deb` 可打包 |
| MyGo（Go，实验） | 仓库自带 `hosts/go/mygo`，`go build ./cmd/axon-mygo`（Go 1.27+） | Go 宿主；MyGo 驱动系统 WebView（WebKitGTK / WebView2 / WKWebView）|

`pip install axon-gui` 只装 Python SDK 与内核，不再带任何宿主依赖；按上表装对应 extra（`[qt]` / `[webview]`）。


> 7.0.0 起 Python 运行时分发根在 `hosts/python/`；Qt 宿主入口 `AxonGUI` / `AxonGUIOptions` / `AxonMagicGUI` 从 `axon.hosts.pyside6` 导入（顶层 `axon` 不再导出）。

```python
from axon.hosts.pywebview import PyWebviewHost

host = PyWebviewHost()
host.register_controller(Echo())
host.open_window("main", "http://127.0.0.1:5173", {"frameless": True})
```

## 语义层（所有宿主一致，不在 caps 里）

| 语义 | Qt | pywebview | Tauri 2 | MyGo | 用法 | 一致性断言 |
| --- | --- | --- | --- | --- | --- | --- |
| 前端 → 后端调用（同步返回、async、kwargs、展开参数、超时、异常回传）| ✅ | ✅ | ✅ | ✅ | `await Axon.Ctl.fn(x)` | `js2py/*`、`js/error` |
| 后端 → 前端调用 / 读属性 / 写属性 | ✅ | ✅ | ✅ | ✅ | `Axon("web").Ctl.fn(x).result()`、`AxonCall.call(...)` | `py2js/*`、`codec/getvar_*` |
| 事件：后端 → 前端、前端 → 后端 | ✅ | ✅ | ✅ | ✅ | `AxonEvent.dispatch_event(name, data)`、`AxonEvent.on(name, cb)` | `event/*` |
| 大字符串编解码（gzip，≥256KB，双向）| ✅ | ✅ | ✅ | ✅ | 自动 | `js2py/big_string`、`py2js/big_string`、`codec/*` |
| 多控制器与按名路由 | ✅ | ✅ | ✅ | ✅ | `AxonController` / `register_controller` | `remote/multi_*` |
| 进程外控制器（协议 v1；Node / Go / C# / Rust SDK）| ✅ | ✅ | ✅ | ✅ | `sdk/*`、`RemoteController` | `remote/*` |
| `Axon.Store` | ✅ | ✅ | ✅ | ✅ | `Axon.Store.set / get` | `store/*` |
| 跨窗口调用 `AxonCross`（`windows` / `call` / `broadcast` / `emit`）| ✅ | ✅ | ✅（示例用 `AXON_TAURI_SECOND=1` 开第二个窗口）| ✅（示例用 `AXON_MYGO_SECOND=1`）| `AxonCross.web("B").Ctl.fn()` | 多窗口验证台 `cross/*`、Tauri 宿主 `cross.rs` |
| 资产（`axon://` / 图片 / 文件）| ✅ | ✅ | ✅ | ✅ | `Axon.Asset` | `asset/*` |

**双向异步调用在语义层，不在 caps 里。** Python ↔ JS 两个方向都是异步的：前端调后端总是返回 Promise（后端同步函数也一样）；后端调前端是 `AxonPYCall` 的请求 + `call_id` 异步回包，不阻塞主线程。`Axon.caps` 只声明「这个宿主有没有某个窗口/资源能力」，不声明调用是否异步。同步的「宿主 → 前端」调用不存在——`sync` 曾声明过又删掉了（见下）。

## 窗口与资源能力（`Axon.caps`）

| 能力 | Qt | pywebview | Tauri 2 | MyGo | `Axon.caps` 里的名字 |
| --- | --- | --- | --- | --- | --- |
| 多窗口（JS 可自行开窗）| ✅ | ✅ | ❌ 窗口只能由宿主创建 | ❌ 窗口只能由宿主创建 | `window.multi` |
| 无边框窗口 | ✅（`AxonGUIOptions.frameless`，6.0.12）| ✅（`frameless`；整窗可拖）| ❌ | ❌ | `window.frameless` |
| 自绘标题栏拖动区 | ✅（Windows `WM_NCHITTEST`，6.0.12）| ❌ | ❌ | ❌ | `window.drag` |
| 原生菜单 | ✅（`QMenu`，选中项以 `windowMenu` 事件回传，6.0.12）| ❌ | ❌ | ❌ | `window.menu` |
| 托盘 | ❌ | ❌ | ⚠ 真实创建成功才声明 | ❌ | `tray` |
| 窗口控制 / 状态 | ✅ 27 种操作 | ✅ 24 种操作 | ✅ 9 种操作 | ✅ 9 种操作 | `window.control` |
| 屏幕信息 | ✅（含工作区）| ✅ | ✅（有显示器时）| ✅（有显示器时）| `window.screens` |
| `axon://` + Range | ✅ | ❌ | ✅（6.0.13）| ✅ | `scheme.range` |
| 渲染进程崩溃事件 | ✅ | ❌ | ❌ | ❌ | `renderCrash` |
| 资产（图片 / 文件）| ✅ `axon://` | ✅ 本机 HTTP（127.0.0.1 临时端口）| ✅ `axon://`（6.0.13）| ✅ `axon://`（Windows `http://axon.localhost/asset/…`）| `asset` |
| 大字符串压缩 | ✅ | ✅ | ✅（压缩通道可用时）| ✅（压缩通道可用时）| `codec` |

`window.control` 的操作：

| 宿主 | 操作 |
| --- | --- |
| Qt | `minimize` `maximize` `restore` `close` `toggle_maximize` `toggle_fullscreen` `fullscreen` `flash` `set_opacity` `always_on_top` `skip_taskbar` `set_title` `set_min_size` `set_max_size` `set_resizable` `show` `hide` `activate` `center` `set_bounds` `move_to` `resize_to` `move_by` `close_guard` `confirm_close` `begin_system_move` `system_menu` |
| pywebview | `minimize` `maximize` `restore` `toggle_maximize` `fullscreen` `toggle_fullscreen` `close` `close_guard` `confirm_close` `always_on_top` `set_title` `show` `hide` `move_to` `resize_to` `move_by` `set_bounds` `center` `activate` `set_min_size` `set_resizable` `set_opacity` `begin_system_move` `system_menu` |
| Tauri 2 | `close` `minimize` `maximize` `unmaximize` `fullscreen` `unfullscreen` `focus` `hide` `show` |
| MyGo | `close` `minimize` `maximize` `unmaximize` `fullscreen` `unfullscreen` `focus` `hide` `show` |

## `window_state` 的字段与 `null`

所有宿主返回同一组字段：

`visible` `minimized` `maximized` `fullscreen` `focused` `alwaysOnTop` `resizable` `x` `y` `width` `height`

**后端观测不到的字段返回 `null`，含义是「该后端不报告」，不是「没有最小化」。** 未知窗口抛 `AxonNotConnectedError`（Tauri 侧为同样语义的错误串）。

| 字段 | Qt | pywebview | Tauri 2 | MyGo |
| --- | --- | --- | --- | --- |
| 几何 `x` `y` `width` `height`、`alwaysOnTop` | ✅ | ✅ | ✅ | ✅ |
| `resizable` | ✅ | ✅ | ✅ | ✅ |
| `minimized` `maximized` `fullscreen` | ✅ | ✅（GTK 读回；其他后端事件 + 控制操作跟踪）| ✅ | ✅ |
| `visible` `focused` | ✅ | `visible` ✅、`focused` `null`（后端没有该属性）| ✅ | ✅ |

```python
state = host.window_state("main")
if state["minimized"] is None:
    pass  # 这个后端不报告，别据此判断
```

## `screens()`

每项含 `x` `y` `width` `height` `scale` `primary`；Qt 另给工作区四字段 `workX` `workY` `workWidth` `workHeight`。所有宿主都支持（Tauri 与 MyGo 在有显示器时声明 `window.screens`）。

## 事件

Python 侧 `AxonEvent` 事件（由宿主派发）：

| 事件 | Qt | pywebview | Tauri 2 | MyGo | 触发 |
| --- | --- | --- | --- | --- | --- |
| `loadFailed` | ✅ | ✅（预检失败）| ✅（6.0.13）| ✅ | 页面加载失败；`{webName, url}` |
| `windowClosed` | ✅ | ✅ | ❌ | ❌ | 窗口关闭 |
| `windowCloseRequested` | ✅ | ✅（6.0.15）| ❌ | ❌ | 用户点关闭且页面注册了关闭守卫（`close_guard`）|
| `windowState` | ✅ | ✅（6.0.15）| ❌ | ❌ | 窗口状态变化（合并 60ms）|
| `windowMenu` | ✅ | ❌ | ❌ | ❌ | 原生菜单选中（`{requestId, id}`）|
| `renderProcessCrashed` | ✅ | ❌ | ❌ | ❌ | 渲染进程崩溃（对应 cap `renderCrash`）|

`host.last_load(name)`（Tauri 侧是 `axon_last_load` 命令，MyGo 侧是 `AxonHost.Command("state")` 的 `last_load`）在加载后为 `{"ok": bool, "url": str}`。

## 加载失败怎么查

pywebview 没有 `loadFinished(bool)`，框架用两段拼出可诊断的结果：

- `open_window` 之前先探一次 URL：`file://` 看文件在不在，`http(s)://` 看服务通不通；失败会派发 `loadFailed` 事件，并让 `host.last_load(name)` 的 `ok` 为 `False`；
- 拿到 `loaded` 事件才算 `ok=True`。

```python
host.open_window("main", "http://127.0.0.1:5173")
print(host.last_load("main"))   # {'ok': False, 'url': 'http://127.0.0.1:5173'}
```

边界要说清：预检只能挡住「服务没起 / 路径写错」，真正的导航错误（例如 500 错误页）pywebview 不抛事件，这种情况只能从页面内容判断。

## 不支持时怎么写

**没有实现的能力不会出现在 `Axon.caps` 里。** 不要用「调用失败」探测能力——先读 caps；宿主对不支持的操作抛 `AxonCapabilityError`，不静默降级。

```js
const caps = Axon.caps;

if (!caps.includes("window.frameless")) {
  // 走系统标题栏
}
```

`Axon.caps` 在通道连上之前是空数组，所以首帧不要依赖它做布局决策；在 `AxonInit()` 之后读。

## 为什么没有同步调用 / 开发者工具

这些能力在框架里都没有真实实现，因此不声明。**同步调用**：WebView 的前端 → 宿主 IPC 只能是 Promise，主线程不能阻塞；宿主 → 前端是异步的 `js::call`。要宣称 `sync` 必须先有真实的阻塞通道（例如 `BlockingQueuedConnection`）与对应断言——Qt 曾声明过它，现已删除。

`window.frameless` / `window.drag` / `window.menu` 在 6.0.12 按「真实消费方 + ADR + 断言」三件齐备加回 Qt 宿主（消费方 AxonShell 0.5 的 `ShellWindow`，断言在多窗口验证台 `host/frameless-window`、`shell/drag-regions`、`shell/menu-event` 等）。托盘（`tray`）由 Tauri 宿主实现并只在创建成功时声明；Qt / pywebview 暂不实现、不声明。这些能力是**可选的扩展**，不是核心语义：加回的前提是「真实消费方 + ADR + 一致性断言」三件齐备。扩展路线与各宿主做法记录在框架的设计文档里，不在用户可见的 API 合同里。

6.0.15 起 pywebview 宿主也补齐了壳原语：`window_control` 24 种操作（`flash` / `skip_taskbar` / `set_max_size` 仍抛 `AxonCapabilityError`；`begin_system_move` / `system_menu` 返回 `False`，由壳的 JS 兜底拖窗）、`window_state` 11 字段、`windowState` / `windowCloseRequested` / `windowClosed` 事件，关闭守卫（`close_guard` / `confirm_close`）生效；`window.drag` / `window.menu` / `tray` 仍不声明。`ShellWindow` 在 pywebview 上可直接用，`AxonShell` 的 `tests/verify_pywebview.py` 29 条断言在真实 WebKitGTK 上跑。

## Tauri（Rust 宿主，实验）

`hosts/rust/tauri`（框架仓库）是 Tauri 2 + Rust 宿主的最小实现：窗口由 Tauri 提供（WebKitGTK / WebView2 / WKWebView），控制器用 `sdk/rust` 的 `#[axon::controller]` 写在 Rust 里，前端用 `TauriTransport`。

```bash
cd hosts/rust/tauri
cargo build --release
AXON_WEB_ROOT=$PWD/web ./target/release/axon-tauri-host
```

Rust 控制器也可以调前端：宿主的 `axon_controller::js::install` 负责把请求推进页面，页面用 `AxonController.register("MyJs", { ping: () => "pong" })` 注册，控制器里 `axon_controller::js::call("MyJs", "ping", vec![], 5000)` 就能拿到返回值（阻塞到回包或超时）。

范围：`call` / `get` / `set`、结果异步推回、大字符串压缩（≥256KB，规则与框架一致）、跨窗口 `AxonCross`（`windows` / `call` / `broadcast` / `emit`）、窗口控制（`axon_window_control` 上述 9 种操作）与窗口状态（`axon_window_state`，字段同 `window_state` 规范）、`axon://` 资产与 Range（6.0.13）、屏幕信息（6.0.13）、加载结果（`loadFailed` 事件与 `last_load`，6.0.13）、托盘（创建成功才声明）。窗口由宿主创建（示例用 `AXON_TAURI_SECOND=1` 开第二个），JS 侧不能自行开窗。宿主侧（Rust 控制器）从 6.0.16 起有服务 API `axon_tauri_host::{runtime, store, events, assets}`——列/开/关窗口、跨窗口调用与广播、收发 `AxonEvent`、读写与网页共用的 `AxonStore`、登记资产，见 API 页「宿主侧服务」一节。

平台：Linux（WebKitGTK）、Windows（WebView2）、macOS（WKWebView）三处的开窗冒烟都在 CI 里跑；`tauri build --bundles deb` 产出 `.deb`。

`Axon.caps` 声明 `window.control`、`asset`、`scheme.range`，有显示器时加 `window.screens`，大字符串压缩可用时加 `codec`，托盘可用时加 `tray`；**没有** `window.state`（早期的 `window.state` 与 `window.control` 重叠、无消费方，6.0.14 起删除），**没有**同步调用（WebView 的 IPC 是 Promise，主线程不能阻塞）。宿主是 Rust 实现，不在 `run_host_caps_tests.py`（只覆盖 Python 宿主）里，caps 与能力由 Tauri 宿主验证台（`AXON_VERIFY=1`，53 条零跳过）与三平台冒烟断言。

## MyGo（Go 宿主，实验）

`hosts/go/mygo`（框架仓库）是 MyGo + Go 宿主的最小实现：窗口由 MyGo 提供（系统 WebView），控制器用 `sdk/go` 的 `Host` 接口写在 Go 里，前端用 `MyGoTransport`。

```bash
cd hosts/go/mygo
go build -o axon-mygo-demo ./cmd/axon-mygo
AXON_WEB_ROOT=$PWD/web ./axon-mygo-demo
```

`web/axon.bundle.js` 由 `core-js/lib/index.ts` 打包而来（`npm run build` 后把 `dist/axon.umd.cjs` 拷进去）。Go 控制器可以调前端：`host.JSCall(web, "MyJs", "ping", nil, 5000)` 阻塞到回包或超时，注册与回程规则同其他宿主。

范围：`call` / `get` / `set`、结果异步推回、大字符串压缩（≥256KB）、跨窗口 `AxonCross`（`windows` / `call` / `broadcast` / `emit`）、窗口控制（`AxonHost.Command` 的 `window_control` 上述 9 种操作）与窗口状态（`window_state`，字段同规范）、`axon://` 资产与 Range、屏幕信息、加载结果（`loadFailed` 事件与 `last_load`）。窗口由宿主创建（示例用 `AXON_MYGO_SECOND=1` 开第二个，`AXON_MYGO_BAD=1` 开加载失败窗口），JS 侧不能自行开窗。宿主侧服务通过 `Host` 方法提供：列/开/关窗口、跨窗口调用与广播、收发 `AxonEvent`、读写与网页共用的 `AxonStore`、登记资产。

平台：Linux（WebKitGTK）、Windows（WebView2）、macOS（WKWebView）三处的开窗冒烟都在 CI 里跑；Go 模块要求 Go 1.27+（MyGo 的约束）。

`Axon.caps` 声明 `window.control`、`asset`、`scheme.range`，有显示器时加 `window.screens`，大字符串压缩可用时加 `codec`；**没有** `window.multi`、`window.frameless`、`window.drag`、`window.menu`、`tray`、`renderCrash` 与同步调用。宿主是 Go 实现，不在 `run_host_caps_tests.py`（只覆盖 Python 宿主）里，caps 与能力由 MyGo 宿主验证台（`AXON_VERIFY=1`，53 条零跳过）与三平台冒烟断言。

## 选型建议

- 需要自定义协议资源、崩溃诊断 → Qt。
- 需要小体积、快启动、无 Qt 依赖 → pywebview；无边框窗口、窗口控制/状态、关闭守卫与 `windowState` / `windowCloseRequested` 事件 6.0.15 起齐全，整窗拖动走壳的 JS 兜底（没有 `window.drag` cap）。
- 需要跨窗口 + 进程外控制器 → 三者都支持，语义一致；Tauri 的窗口由宿主创建，JS 不能自行开窗。
- 需要 Rust 写窗口与业务、又想零 Python 运行时 → Tauri 宿主；控制器可以在 Rust 里，也可以仍用 Python / Node / Go / C# 进程外控制器。
- 想要 Go 写窗口与业务 → MyGo 宿主；控制器在 Go 进程内，也可用 `AxonRemote` 接其他语言的 sidecar。

## 再加一个宿主 / 一种语言

目录规则与步骤见框架仓库的 [`spec/adding-a-host.md`](https://github.com/AxonGUI/Axon/blob/main/spec/adding-a-host.md) 与 [`hosts/README.md`](https://github.com/AxonGUI/Axon/blob/main/hosts/README.md)：
Python 适配在 `hosts/python/<框架>/`，前端传输在 `core-js/lib/hosts/<框架>.ts`，原生宿主在 `hosts/<语言>/<框架>/`；新增语言控制器 SDK 要过 22+5 条一致性套件。

## 宿主能力表怎么防漂移

能力表写在本页和宿主的 caps 常量里（`PYSIDE6_CAPS` / `_PYWEBVIEW_CAPS`；Tauri 的 caps 在 `hosts/rust/tauri/src/lib.rs` 与验证台 `index_tauri.html` 的期望集；MyGo 的 caps 在 `hosts/go/mygo/host.go` 与验证台 `index_mygo.html` 的期望集）。框架仓库里有一条契约测试把 Python 宿主和固定词表钉在一起：

```bash
cd hosts/python && uv run python tests/run_host_caps_tests.py
```

它断言三件事：caps 只能出现在固定词表（11 个）里；两个 Python 宿主的集合与测试里的期望集**精确相等**（与本页矩阵对应）；声明为不支持的操作必须抛 `AxonCapabilityError`（不能静默 no-op）。CI 每次跑。Tauri 与 MyGo 宿主由各自的验证台断言（`__axonExpectedCaps` 的 `need` / `forbid`）与三平台冒烟兜底。

所以给宿主加能力时的顺序是：先改测试里的期望集合 → 改宿主常量 → 改本页矩阵，三处不一致就红。
