# 宿主能力矩阵

Axon 的语义（调用、属性、事件、编解码、多控制器、进程外控制器）在所有宿主上一致；宿主的差异只体现在**窗口能力**上，前端通过 `Axon.caps` 同步读取，据此降级。

目前有三套宿主：

| 宿主 | 安装 | 说明 |
| --- | --- | --- |
| Qt（默认）| `pip install axon-gui` | PySide6 + QWebEngine；`axon://` 资源、崩溃诊断齐全 |
| pywebview | `pip install axon-gui pywebview` | 系统 WebView（WebKitGTK / WebView2 / WKWebView）；启动快、体积小、可无边框 |
| Tauri 2（实验） | 仓库自带 `hosts/rust/tauri`，`cargo build --release` | Rust 宿主；三平台 WebView，`.deb` 可打包 |

```python
from axon.hosts.pywebview import PyWebviewHost

host = PyWebviewHost()
host.register_controller(Echo())
host.open_window("main", "http://127.0.0.1:5173", {"frameless": True})
```

## 能力对照

| 能力 | Qt | pywebview | Tauri 2 | 前端怎么判断 |
| --- | --- | --- | --- | --- |
| 多窗口 | ✅ | ✅ | ⚠ 只能宿主创建 | `window.multi` |
| 窗口控制 / 状态 | ✅ 27 种操作，状态含 `alwaysOnTop` / `resizable` | ✅ 5 种（最小化/最大化/还原/全屏/关闭），状态含几何与焦点 | ✅ 9 种操作 + 状态 | `window.control` |
| 屏幕信息 | ✅（含工作区） | ✅ | ✅（6.0.13，含工作区） | `window.screens` |
| 无边框窗口 | ✅（`AxonGUIOptions.frameless`，6.0.12） | ✅（整窗拖动） | ❌ | `window.frameless` |
| 自绘标题栏拖动区 | ✅（Windows `WM_NCHITTEST`，6.0.12） | ❌ | ❌ | `window.drag` |
| 原生菜单 | ✅（`QMenu`，选中项以 `windowMenu` 事件回传，6.0.12） | ❌ | ❌ | `window.menu` |
| `axon://` + Range | ✅ | ❌ | ✅（6.0.13） | `scheme.range` |
| 资产（图片/文件直出） | ✅ 自定义协议 | ✅ 本机 HTTP（127.0.0.1 临时端口） | ✅ `axon://` 自定义协议（6.0.13） | `asset` |
| 渲染进程崩溃事件 | ✅ | ❌ | ❌ | `renderCrash` |
| 大字符串压缩 | ✅ | ✅ | ✅ | `codec` |
| 托盘 | ❌ | ❌ | ⚠ 创建成功才声明 | `tray` |

## `window_state` 里的 `null` 是什么意思

Qt 的窗口状态全部可读（可见、最小化、最大化、全屏、焦点、几何）；pywebview 只有几何与置顶可读，最小化/最大化/全屏只有**事件**没有读回，可见/焦点连属性都没有。

所以 pywebview 下这几个字段返回 `null`，含义是「该后端不报告」，不是「没有最小化」：

```python
state = host.window_state("main")
if state["minimized"] is None:
    pass  # 这个后端不报告，别据此判断
```

**没有实现的能力不会出现在 `Axon.caps` 里**。前端不要用「调用失败」来探测能力——先读 caps；宿主侧对不支持的操作抛 `AxonCapabilityError`，不会静默降级。

## 不支持时怎么写

```js
const caps = Axon.caps;

if (!caps.includes("window.frameless")) {
  // 走系统标题栏
}

```

`Axon.caps` 在通道连上之前是空数组，所以首帧不要依赖它做布局决策；在 `AxonInit()` 之后读。

## 为什么没有同步调用 / 托盘 / 开发者工具

这些在框架里都没有真实实现，因此不声明。**同步调用**：WebView 的前端→宿主 IPC 只能是 Promise，主线程不能阻塞；宿主→前端是异步的 `js::call`。要宣称 `sync` 必须先有真实的阻塞通道（例如 `BlockingQueuedConnection`）与对应断言——之前 Qt 声明过它，现已删除。

`window.tray` 与 `devtools` 同样仍无实现、不在任何 caps 中。`window.frameless` / `window.drag` / `window.menu` 在 6.0.12 按「真实消费方 + ADR + 断言」三件齐备加回 Qt 宿主（消费方 AxonShell 0.5 的 `ShellWindow`，断言在多窗口验证台 `host/frameless-window`、`shell/drag-regions`、`shell/menu-event` 等）。

这些能力是**可选的扩展**，不是核心语义：加回的前提是「真实消费方 + ADR + 一致性断言」三件齐备。
托盘与开发者工具的扩展路线与各宿主做法，记录在框架的设计文档里，不在用户可见的 API 合同里。

## 加载失败怎么查

pywebview 没有 `loadFinished(bool)`，框架用两段拼出可诊断的结果：

- `open_window` 之前先探一次 URL：`file://` 看文件在不在，`http(s)://` 看服务通不通；失败会派发 `loadFailed` 事件，并让 `host.last_load(name)` 的 `ok` 为 `False`；
- 拿到 `loaded` 事件才算 `ok=True`。

```python
host.open_window("main", "http://127.0.0.1:5173")
print(host.last_load("main"))   # {'ok': False, 'url': 'http://127.0.0.1:5173'}
```

边界要说清：预检只能挡住「服务没起 / 路径写错」，真正的导航错误（例如 500 错误页）pywebview 不抛事件，这种情况只能从页面内容判断。

## Tauri（Rust 宿主，实验）

`hosts/rust/tauri`（框架仓库）是 Tauri 2 + Rust 宿主的最小实现：窗口由 Tauri 提供（WebKitGTK / WebView2 / WKWebView），控制器用 `sdk/rust` 的 `#[axon::controller]` 写在 Rust 里，前端用 `TauriTransport`。

```bash
cd hosts/rust/tauri
cargo build --release
AXON_WEB_ROOT=$PWD/web ./target/release/axon-tauri-host
```

Rust 控制器也可以调前端：宿主的 `axon_controller::js::install` 负责把请求推进页面，页面用 `AxonController.register("MyJs", { ping: () => "pong" })` 注册，控制器里 `axon_controller::js::call("MyJs", "ping", vec![], 5000)` 就能拿到返回值（阻塞到回包或超时）。

范围：`call` / `get` / `set`、结果异步推回、大字符串压缩（≥256KB，规则与框架一致）、跨窗口 `AxonCross.windows()` / `call` / `broadcast` / `emit`、窗口控制（`axon_window_control`：hide/show/maximize/unmaximize/fullscreen/minimize/close/focus，配合 `axon_window_state`）、`axon://` 资产与 Range（6.0.13）、屏幕信息（6.0.13）、加载结果（`loadFailed` 事件与 `last_load`，6.0.13）、托盘（创建成功才声明）。窗口由宿主创建（示例用 `AXON_TAURI_SECOND=1` 开第二个），JS 侧不能自行开窗。

平台：Linux（WebKitGTK）、Windows（WebView2）、macOS（WKWebView）三处的开窗冒烟都在 CI 里跑；`tauri build --bundles deb` 产出 `.deb`。

`Axon.caps` 声明 `window.control`、`window.state`、`asset`、`scheme.range`，有显示器时加 `window.screens`，大字符串压缩可用时加 `codec`，托盘可用时加 `tray`；**没有**同步调用（WebView 的 IPC 是 Promise，主线程不能阻塞）。宿主是 Rust 实现，所以它不在 `run_host_caps_tests.py`（只覆盖 Python 宿主）里，caps 与能力由 Tauri 宿主验证台（`AXON_VERIFY=1`，53 条零跳过）与三平台冒烟断言。

## 选型建议

- 需要自定义协议资源、崩溃诊断 → Qt。
- 需要小体积、快启动、无 Qt 依赖 → pywebview；无边框窗口与整窗拖动在 pywebview 上可用。
- 需要跨窗口 + 进程外控制器 → 三者都支持，语义一致；Tauri 的窗口由宿主创建，JS 不能自行开窗。
- 需要 Rust 写窗口与业务、又想零 Python 运行时 → Tauri 宿主；控制器可以在 Rust 里，也可以仍用 Python/Node/Go/C# 进程外控制器。

## 再加一个宿主 / 一种语言

目录规则与步骤见框架仓库的 [`spec/adding-a-host.md`](https://github.com/AxonGUI/Axon/blob/main/spec/adding-a-host.md) 与 [`hosts/README.md`](https://github.com/AxonGUI/Axon/blob/main/hosts/README.md)：
Python 适配在 `core-py/axon/hosts/<框架>/`，前端传输在 `core-js/lib/hosts/<框架>.ts`，原生宿主在 `hosts/<语言>/<框架>/`；新增语言控制器 SDK 要过 22+5 条一致性套件。

## 宿主能力表怎么防漂移

能力表有两处会写：本页矩阵与两个宿主的常量（`PYSIDE6_CAPS` / `_PYWEBVIEW_CAPS`）。框架仓库里有一条契约测试把两边钉在一起：

```bash
cd core-py && uv run python tests/run_host_caps_tests.py
```

它断言三件事：caps 只能出现在固定词表里；两个宿主的集合与本页矩阵**精确相等**；声明为不支持的操作必须抛 `AxonCapabilityError`（不能静默 no-op）。CI 每次跑。

所以给宿主加能力时的顺序是：先改测试里的期望集合 → 改宿主常量 → 改本页矩阵，三处不一致就红。
