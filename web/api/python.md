# 宿主侧 API（Python / Rust / Go）

宿主侧写控制器、调前端用的 API。网页侧的 `Axon.*` 见 [网页侧 API](/api/javascript)。
语义层在四套宿主上一致；宿主侧按语言分页签（Python / Rust / Go）。

<LangTabs>
<template #python>


```python
from axon import (
    AxonController, Axon, AxonCall, AxonEvent, AxonStore,
)
from axon.hosts.pyside6 import AxonGUI, AxonMagicGUI
```

分发包名是 `axon-gui`，模块名是 `axon`。`axon` 模块是 Python 宿主的公共 API；下面标着 PySide6 的小节是该宿主专属入口，其余小节通用。

## 类型

包内带 `py.typed`（PEP 561），所以在你的项目里 `from axon.hosts.pyside6 import AxonGUI` 是有类型的，
mypy / pyright 会真的检查我们这边的注解。框架自身按 `mypy --strict` 维护，CI 会挡回归。

动态部分（`Axon("web").任何控制器`）在 Python 侧是 `Any` —— 控制器名只有运行时知道：

```python
from typing import Any, cast

future = Axon("MainView").Calc.add(2, 3)      # 返回 AxonFuture[Any]
sum_: int = future.result(5)
```

需要强类型时可以自己包一层：

```python
class CalcApi:
    def add(self, a: int, b: int) -> AxonFuture[int]: ...

calc = cast(CalcApi, Axon("MainView").Calc)
```

## `AxonGUI` —— 窗口（PySide6）

```python
from PySide6.QtWidgets import QApplication
from axon.hosts.pyside6 import AxonGUI

app = QApplication(sys.argv)
view = AxonGUI("MainView", "http://127.0.0.1:8000/")   # 窗口名 + 页面地址
view.resize(1200, 700)
view.show()
app.exec()
```

| 参数 | 说明 |
| --- | --- |
| `web_name` | 窗口名，进程内唯一；控制器和 `Axon("...")` 都用它定位 |
| `url` | 页面地址，可以是 `http://`、`file://` |
| `options` | `{"disable_native_context_menu": True}` 可关掉 Qt 原生右键菜单，让前端自己画；`crash_recovery` / `crash_reload_limit` 控制崩溃后的行为（见下文「崩溃之后」） |

| 方法 / 属性 | 说明 |
| --- | --- |
| `get_web(web_name)` | 取已创建的窗口（类方法） |
| `windows()` | 所有还开着的窗口名 |
| `registerChannel(id, obj)` | 额外暴露一个 QObject 给页面 |
| `web_name` | 窗口名 |

页面加载完成且 JS 通道就绪后，会向页面派发 `loadFinished` 事件。

### 崩溃之后（PySide6）

渲染进程崩掉（窗口还在、页面进程没了）时，Axon 做三件事，而不是留一张白纸：

1. 发给这个窗口、还在等回包的调用**立刻**变成 `AxonChannelLostError`（`CHANNEL_LOST`）——以前它们会一直挂着，没写 `timeout` 就是永远；
2. 在 Python 侧派发 `renderProcessCrashed` 事件，帮你把「刚才崩了」这件事记下来；
3. 默认自动重载页面，重载后通道重新握手、调用恢复可用。当前状态看 `view.render_crashed` / `view.last_crash`。

```python
from axon import AxonEvent

AxonEvent.add_listener(
    "renderProcessCrashed",
    lambda info: print(f"{info['webName']} 崩了：{info['status']}，作废 {info['failedCalls']} 个调用"),
)
```

事件参数：`webName`、`status`（如 `KilledTerminationStatus`）、`exitCode`、`failedCalls`、`willReload`。

重载有上限（默认连续 3 次），页面稳定 5 秒才把计数清零，避免「崩-重载-崩」死循环。要自己接管恢复：

```python
view = AxonGUI("MainView", url, options={"crash_recovery": "none", "crash_reload_limit": 3})
```

`"none"` 时只记录状态、派发事件，不重载。

## `AxonController` —— 让 JS 能调用宿主

```python
from axon import AxonController

@AxonController("MainView")            # 只在这个窗口可用
class Calc:
    def add(self, a: int, b: int) -> int:
        return a + b

@AxonController()                      # 所有窗口可用，控制器名 = 类名
class Common:
    ...
```

签名：`AxonController(web_name="*", id=None, shared=False)`

| 参数 | 说明 |
| --- | --- |
| `web_name` | 字符串或列表；`"*"` 表示所有窗口（含之后创建的窗口） |
| `id` | 控制器名，默认等于类名；JS 侧用 `Axon.<id>.<方法>` |
| `shared` | 为 `True` 时所有窗口共用一个实例 |

实例化时机：窗口创建（或控制器注册）时惰性创建。方法分两类：

- `def method(...)` → 工作线程池执行
- `async def method(...)` → asyncio 事件循环执行

## `Axon` —— 调用 JS

```python
from axon import Axon

js = Axon("MainView")              # 窗口名

js.DocsJS.mirror({"hello": "world"}).result(5)   # 调用并等结果（秒）
js.DocsJS.value.get(5)                            # 读 JS 属性
js.DocsJS.value = 99                              # 写 JS 属性（发出即忘）
```

### 该用 `.result()` 还是 `await`？

只看一件事：**你所在的函数是不是 `async def`**。

```python
@AxonController("MainView")
class Demo:
    def sync_method(self):                    # 普通 def -> 用 .result(超时秒数)
        return Axon("MainView").DocsJS.mirror({"a": 1}).result(5)

    async def async_method(self):             # async def -> 用 await
        return await Axon("MainView").DocsJS.mirror({"a": 1})
```

普通 `def` 里写 `await` 是语法错误；`async def` 里写 `.result()` 会把事件循环线程卡住
（阻塞等待，期间同一循环上的其它协程都没法跑）。所以这不是风格问题，是必须配对。

| 形式 | 说明 |
| --- | --- |
| `js.Ctrl.fn(*args, kwargs={...})` | 返回 `AxonFuture` |
| `js.Ctrl.fn(...).result(timeout)` | 同步等结果，超时抛异常 |
| `await js.Ctrl.fn(...)` | 异步等结果 |
| `js.Ctrl.prop.get(timeout)` | 读属性 |
| `js.Ctrl.prop = v` | 写属性 |

窗口不存在（或已关闭）时 `.result()` 抛 `AxonNotConnectedError`（``web `X` not found``）；窗口还在但页面没完成 `AxonInit()` 时立即抛 `AxonWindowNotReadyError`（``窗口 `X` 还没有就绪（页面还没有完成 AxonInit）``，不等超时）；JS 侧抛的错会变成 `JSRuntimeError`。

## `AxonCall` —— 模块级函数

`AxonCall` 是四个函数的命名空间，等价于直接 import 它们：

```python
from axon import AxonCall

AxonCall.call("MainView", "DocsJS", "mirror", [{"a": 1}])
AxonCall.setVar("MainView", "DocsJS", "value", 99)
AxonCall.getVar("MainView", "DocsJS", "value")
AxonCall.broadcast("DocsJS", "note", ["hi"])       # 返回 list[Future]，发给所有窗口
```

签名：

```python
call(web_name, controller_id, func, args=(), kwargs=None)
setVar(web_name, controller_id, var_name, value)
getVar(web_name, controller_id, var_name)
broadcast(controller_id, func, args=(), kwargs=None) -> list[Future]
```

## `AxonEvent` —— 事件

```python
from axon import AxonEvent

AxonEvent.add_listener("demo:pong", handler)          # 监听 JS 发来的事件
AxonEvent.add_listener("demo:once", handler, {"once": True})
AxonEvent.remove_listener("demo:pong", handler)
AxonEvent.remove_all_listeners("demo:pong")

AxonEvent.dispatch_event("demo:pong", 1, 2)           # 只在 Python 内部派发
AxonEvent.dispatch_js_event("MainView", "demo:event", ["hello"])   # 发给页面
AxonEvent.dispatch_js_event_batch("demo:event", ["hello"], web_names="*")  # 发给所有窗口
```

监听器在工作线程里执行；异常只打印，不影响其它监听器。

## `AxonStore` —— 跨端键值

```python
from axon import AxonStore

store = AxonStore("docs-store", "MainView")   # 名字要和对端一致
store.set("user", "travis")                    # 写并同步给页面
store.get("user")                              # 读本地缓存
store.prop("theme").set("dark")
store.prop("theme").value
store.release()
```

| 成员 | 说明 |
| --- | --- |
| `AxonStore(id, *web_names, auto_create=True)` | 同名复用；`web_names` 是这个 store 服务的窗口 |
| `get(name)` / `prop(name)` | 读一个键（本地缓存） |
| `set(name, value)` | 写并推给所有关联窗口 |
| `setFromPeer(name, value)` | 接收 JS 写入（框架内部用） |
| `AxonStore.shared` | 进程级共享 store |
| `release()` | 注销 |

## `AxonMagicGUI` —— 回到 Qt 主线程（PySide6）

```python
from PySide6.QtWidgets import QApplication
from axon.hosts.pyside6 import AxonMagicGUI

app = QApplication(sys.argv)
AxonMagicGUI()                        # 创建一次

def on_main() -> str:
    return "现在在 Qt 主线程"

result = AxonMagicGUI.run(on_main).result(5)
```

未初始化时调用 `run()` 会抛 `RuntimeError: init AxonMagicGUI first`。

## 错误

| 类 | `code` | 什么时候 |
| --- | --- | --- |
| `AxonTimeoutError` | `TIMEOUT` | 等不到 JS 回包（同时继承内置 `TimeoutError`） |
| `AxonNotConnectedError` | `NOT_CONNECTED` | 目标窗口不存在 / 已经关掉 |
| `AxonWindowNotReadyError` | `WINDOW_NOT_READY` | 目标窗口还在，但页面还没完成 `AxonInit()`（继承 `AxonNotConnectedError`，立即失败） |
| `AxonChannelLostError` | `CHANNEL_LOST` | 通道中途断开（页面卸载 / 渲染进程崩溃），发出去的调用等不到回包 |
| `JSRuntimeError` | `JS_RUNTIME` | JS 侧抛了异常，被带回来 |
| `AxonError` | `AXON` | 上面五个的基类 |

```python
from axon import Axon, AxonTimeoutError, JSRuntimeError

try:
    Axon("MainView").DocsJS.mirror({"a": 1}).result(5)
except AxonTimeoutError:
    print("JS 没在 5 秒内回")
except JSRuntimeError as exc:
    print("JS 里炸了：", exc)
```

## `AxonCross` —— 跨窗口

```python
from axon import AxonCross

AxonCross.windows()                       # ['main', 'charts']
AxonCross.has("charts")                   # True
AxonCross.call("charts", "Charts", "reload", "600s").result(5)
AxonCross.broadcast("Toasts", "show", "已保存")      # {web: Future}
AxonCross.emit("theme:changed", "dark")             # 所有窗口
AxonCross.emit_to("charts", "theme:changed", "dark")  # 一个窗口
```

| 成员 | 说明 |
| --- | --- |
| `windows()` | 现在开着的窗口名（关窗会自动摘掉） |
| `has(web)` | 这个窗口还在不在 |
| `call(web, controller, func, *args, kwargs=None, timeout=None)` | 调 JS 方法，返回 Future；`timeout` 单位**秒** |
| `broadcast(controller, func, *args, kwargs=None, timeout=None, exclude=())` | 打到所有窗口，返回 `{web: Future}` |
| `results(futures, timeout=None)` | 等一组广播结果，返回 `[{web, ok, value?/error?}]` |
| `emit(type, *args, exclude=())` | 事件发给所有窗口 |
| `emit_to(web, type, *args)` | 事件发给指定窗口 |

未就绪窗口（在表里，但页面还没完成 `AxonInit()`）：`call` / `emit_to` 立即失败（不等 `timeout`），
`broadcast` 逐窗口返回 `{web, ok: False, error: "AxonWindowNotReadyError: 窗口 … 还没有就绪（页面还没有完成 AxonInit）"}`，
`emit` 跳过它们不计数。窗口不存在或已关闭时 `call` 立即抛 `AxonNotConnectedError`（``web `X` not found``）。

## 异常

| 异常 | 何时出现 |
| --- | --- |
| `AxonNotConnectedError`（``web `X` not found``）| 窗口名不存在（还没创建或已销毁） |
| `AxonWindowNotReadyError`（``窗口 `X` 还没有就绪（页面还没有完成 AxonInit）``）| 窗口在表里，但页面还没完成 `AxonInit()`；立即失败，不等 timeout |
| `JSRuntimeError` | JS 侧方法抛了错，消息里带原文 |
| `TimeoutError`（`Future.result`） | 等结果超时 |

## 自检

仓库自带一套真 WebEngine 的断言：

<HostTabs>
<template #pyside6>

PySide6 验证台 76 条，覆盖两条通道、store、事件、语法糖：

```bash
hosts/python/.venv/bin/python hosts/python/tests/run_web_tests.py
```

</template>
<template #pywebview>

pywebview 验证台 74 条，两条 Qt 专属的 `py/magic_gui*` 不适用：

```bash
hosts/python/.venv/bin/python hosts/python/tests/run_web_tests.py --host pywebview
```

</template>
<template #tauri>

Tauri 验证台 53 条零跳过（`AXON_VERIFY=1`）：

```bash
cargo run --release -p axon-tauri-host --manifest-path hosts/rust/Cargo.toml
```

</template>
<template #mygo>

MyGo 验证台 53 条零跳过：

```bash
cd hosts/go/mygo && go run ./cmd/axon-mygo
```

</template>
</HostTabs>

其它批次：多窗口 37 条、崩溃与断线 20 条、`axon://` 媒体 11 条、宿主能力契约 4 条；全部读数见[验证台读数](/notes/verified)。

</template>
<template #rust>

Rust 宿主（Tauri）的宿主侧用两个 crate：`axon-controller`（控制器与调前端的桥）和 `axon-tauri-host`（Tauri 宿主壳）。
两个都还没发到 crates.io，按官方 Tauri 模板的写法用 git 依赖（版本号与框架相同）：

```toml [src-tauri/Cargo.toml]
[dependencies]
axon-controller = { git = "https://github.com/AxonGUI/Axon", tag = "v7.0.0" }
axon-tauri-host = { git = "https://github.com/AxonGUI/Axon", tag = "v7.0.0" }
serde_json = "1"
```

## `builder` —— 建 Tauri 宿主

```rust [src-tauri/src/main.rs]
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

`builder(controllers, web_root)` 装上 Tauri 宿主自带的窗口与 `Axon.*` 基础（`Axon` / `AxonCross` / `AxonEvent`）、
`axon://` 资源协议与托盘；`web_root` 是前端构建产物目录。窗口创建、关闭与几何由宿主管（Tauri 侧网页不能自行开窗），
能力见[宿主能力矩阵](/guide/hosts)。环境变量 `AXON_REMOTE="命令 参数…"` 可挂一个进程外控制器
（见[多语言控制器](/guide/remote-controllers)）。

## 控制器 —— 让网页调用 Rust

```rust
use axon_controller as axon;

struct Greeter;

#[axon::controller]
impl Greeter {
    #[axon]
    fn greet(&self, name: String) -> String {
        format!("你好，{name}！")
    }
}
```

与 Python 的 `@AxonController` 同协议：

| 约定 | Rust 写法 |
| --- | --- |
| 控制器名 | 类型名；JS 侧是 `Axon.<类型名>` |
| 方法 | `#[axon]`；默认方法名，`#[axon(name = "...")]` 改名 |
| 属性读 | `#[axon(get = "total")]` 标在 `fn total(&self) -> i32` 上 |
| 属性写 | `#[axon(set = "total")]` 标在 `fn set_total(&mut self, value: i32)` 上 |
| 参数 | `serde_json::from_value`，整数不收小数；关键字参数按参数名匹配 |
| 返回值 | 需 `Serialize` |
| 出错 | 返回 `Result<T, InvokeError>`；`InvokeError::typed("RangeError", "消息")` 指定给 JS 看的类型名 |
| 执行 | 每次请求一个工作线程，同步方法不挡页面（`async fn` 暂不支持） |

```rust
#[axon]
fn checked(&self, n: i32) -> Result<i32, axon::InvokeError> {
    if n < 0 {
        return Err(axon::InvokeError::typed("RangeError", "n 不能为负"));
    }
    Ok(n)
}
```

JS 侧收到 `AxonRemoteError`（`message` 一行、`detail` 是远端错误细节）。

## 调前端 —— `axon_controller::js`

宿主侧也能反方向调网页。Tauri 宿主已装好回包桥，控制器线程里直接用 `axon_controller::js`：

```rust
use serde_json::json;

let mirrored = axon_controller::js::call("DocsJS", "mirror", vec![json!({"a": 1})], 5_000)?;
let value = axon_controller::js::get("DocsJS", "value", 5_000)?;
axon_controller::js::set("DocsJS", "value", json!(99), 5_000)?;
```

| 函数 | 说明 |
| --- | --- |
| `js::call(controller_id, prop, args, timeout_ms)` | 调 JS 方法，阻塞到回包或超时 |
| `js::call_with_kwargs(controller_id, prop, args, kwargs, timeout_ms)` | 带关键字参数的调用 |
| `js::get(controller_id, prop, timeout_ms)` | 读 JS 属性 |
| `js::set(controller_id, prop, value, timeout_ms)` | 写 JS 属性 |

超时、回包解析失败或桥没装（非 Tauri 自建宿主）都返回 `Err(String)`。`js::call` 是阻塞调用，别在 Tauri 主线程里用。

## 宿主侧服务 —— `runtime` / `store` / `events` / `assets`

宿主侧（Rust 控制器）也能像 Python 宿主那样开窗、跨窗口调用、收发事件与读写 `AxonStore`，API 在 `axon_tauri_host::{runtime, store, events, assets}` 下：

```rust
use serde_json::json;
use axon_tauri_host::{runtime, store, events};

// 窗口：列表 / 开窗（页面路径相对 frontendDist）/ 关窗
let webs = runtime::windows();
runtime::open_window("charts", "demo/cross-window.html", "charts", 900.0, 620.0)?;
runtime::close_window("charts")?;

// 跨窗口：调某个窗口里的 JS 控制器，或广播给所有窗口
let note = runtime::call_js("charts", "DocsJS", "note", vec![json!("hi")], 5_000)?;
let results = runtime::broadcast_js("DocsJS", "note", vec![json!("hi")], Default::default(), &[], 5_000);

// 事件：给网页推 AxonEvent（JS 侧 AxonEvent.addListener 接收），或监听网页发来的事件
let delivered = runtime::emit("demo:cross", &[json!("hi")], &[]);
events::on("demo:pong", |args| println!("{args:?}"));

// Store：与网页 AxonStore 共用同一张表
store::write("docs-store", "k", json!("v"));
let v = store::read("docs-store", "k");
```

| 模块 | 函数 | 说明 |
| --- | --- | --- |
| `runtime` | `windows()` / `has_window(label)` | 当前窗口名（排序）/ 窗口是否存在 |
| `runtime` | `open_window(label, page, title, width, height)` / `close_window(label)` | 开窗（加载应用内页面，重名报错）/ 关窗（不存在返回 `Ok(false)`）；自动切回主线程 |
| `runtime` | `call_js(web, controller, func, args, timeout_ms)` / `call_js_with_kwargs(web, controller, func, args, kwargs, timeout_ms)` / `get_js(web, controller, prop, timeout_ms)` / `set_js(web, controller, prop, value, timeout_ms)` | 调/读写指定窗口里的 JS 控制器，阻塞到回包或超时 |
| `runtime` | `broadcast_js(controller, func, args, kwargs, exclude, timeout_ms)` | 广播给所有窗口（可排除），返回 `[{web, ok, value\|error}]` |
| `runtime` | `emit(event, args, exclude)` / `emit_to(web, event, args, timeout_ms)` | 给网页发 `AxonEvent`，返回送达窗口数 / 等单个窗口的回执 |
| `runtime` | `run_on_main_thread(f)` / `is_main_thread()` / `main_label()` | 回 UI 主线程执行（已在主线程就地执行）/ 主窗口名 |
| `store` | `create(id, web)` / `remove_web(id, web)` / `read(id, key)` / `write(id, key, value)` | 与网页 `AxonStore` 共用同一张表；`write` 会推 `setFromPeer` 给持有该 store 的窗口 |
| `events` | `on(event, listener)` | 监听网页 `AxonEvent.dispatchPYEvent` 发来的事件；监听器在请求线程里调用，碰窗口请用 `run_on_main_thread` |
| `assets` | `from_bytes(data, name)` / `from_file(path)` / `release(url)` / `count()` | 资产登记，返回 URL（Windows 上是 `http://axon.localhost/asset/…`，其余平台是 `axon://asset/…`） |

`Axon.window()` 的窗口控制操作（最小化/最大化/置顶等）仍由网页侧 `window_control` 驱动；Rust 侧提供的是上面这些「宿主 → 页面」的入口。
主窗口名由 `AXON_MAIN_LABEL` 指定，默认取 `tauri.conf.json` 的第一个窗口；`js::install` 只装在主窗口上，`web_name` 取窗口 label。

## 自检

Rust 宿主验证台在框架仓库 `hosts/rust/tauri`（`AXON_VERIFY=1` 跑 53 条零跳过）；跨语言协议一致性套件见
[多语言控制器](/guide/remote-controllers)。读数见[验证台读数](/notes/verified)。

</template>
<template #go>

Go 宿主（MyGo）的宿主侧用两个模块：`github.com/AxonGUI/Axon/sdk/go`（控制器内核与调前端桥）和
`github.com/AxonGUI/Axon/hosts/go/mygo`（MyGo 宿主壳）。按模板写法用 Go modules 依赖（版本号与框架同 tag）：

```go [go.mod]
module example.com/myapp

go 1.27.3

require (
	github.com/AxonGUI/Axon/hosts/go/mygo v0.1.0
	github.com/AxonGUI/Axon/sdk/go v0.3.0
	github.com/egoist/mygo v0.11.1
)
```

## `New` —— 建 MyGo 宿主

```go [main.go]
package main

import (
	axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

type Greeter struct{}

func (g *Greeter) Greet(name string) string {
	return "你好，" + name + "！"
}

func main() {
	host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Greeter{})
	if err != nil {
		panic(err)
	}
	if err := host.JSInstall(); err != nil {
		panic(err)
	}
	mygo.App.WhenReady(func() {
		host.OpenWindow(host.MainLabel(), mygo.WindowOptions{
			Title:  "Axon MyGo",
			URL:    axonmygo.DefaultPage(),
			Width:  900,
			Height: 600,
		})
	})
	if err := mygo.App.Run(); err != nil {
		panic(err)
	}
}
```

`axonmygo.New(webRoot, controllers...)` 创建宿主并注册控制器，`JSInstall()` 安装宿主 → 页面的调用桥，
`WhenReady` 后 `OpenWindow` 开窗，`mygo.App.Run()` 启动事件循环。`webRoot` 是前端构建产物目录。
环境变量 `AXON_MAIN_LABEL` 指定主窗口名（默认 `main`），`AXON_REMOTE` 可挂进程外控制器。

## 控制器 —— 让网页调用 Go

```go
type Echo struct {
	Total float64 `axon:"total"`
}

func (e *Echo) Add(a, b float64) float64 { return a + b }
func (e *Echo) Get_total() float64       { return e.Total }
```

| 约定 | Go 写法 |
| --- | --- |
| 控制器名 | 结构体类型名（可用 `axon.WithName("…")` 覆盖） |
| 方法 | 导出方法，名字首字母转小写（`Add` → `add`） |
| 属性读/写 | 导出字段，默认名字首字母转小写，可用 `axon:"total"` 改名；`axon:"-"` 隐藏 |
| 参数 | 只支持位置参数；带 `kwargs` 的调用会明确报错；整数收到小数报错不截断 |
| 返回值 | JSON 可序列化值；最后一个返回值是 `error` 时，非 nil 会变成 JS 侧 rejected promise |
| 出错 | 自定义错误类型实现 `AxonType() string` 可指定给 JS 看的类型名 |
| 执行 | 每个请求一个 goroutine，不卡界面；共享状态自己加锁 |

控制器实例必须传指针（`&Echo{}`）；字段与同名方法冲突时 `New` 直接报错。`axon.Serve(&Echo{})` 是只走 stdio 的旧入口，用于进程外控制器。

## 调前端 —— `axon.JSCall` / `JSGet` / `JSSet`

宿主启动时调用 `host.JSInstall()` 装好回包桥后，Go 控制器线程里直接用：

```go
import (
	"time"

	axon "github.com/AxonGUI/Axon/sdk/go"
)

mirrored, err := axon.JSCall("DocsJS", "mirror", []any{map[string]any{"a": 1}}, 5*time.Second)
value, err := axon.JSGet("DocsJS", "value", 5*time.Second)
_, err = axon.JSSet("DocsJS", "value", 99, 5*time.Second)
```

| 函数 | 说明 |
| --- | --- |
| `axon.JSCall(controller, prop, args, timeout)` | 调 JS 方法，阻塞到回包或超时（`timeout` 是 `time.Duration`） |
| `axon.JSCallWithKwargs(controller, prop, args, kwargs, timeout)` | 带关键字参数的调用 |
| `axon.JSGet(controller, prop, timeout)` | 读 JS 属性 |
| `axon.JSSet(controller, prop, value, timeout)` | 写 JS 属性 |

## 宿主侧服务 —— 事件 / Store / 资产 / 窗口

```go
// 事件：监听网页 AxonEvent.dispatchPYEvent，或向网页推事件
host.OnEvent("demo:pong", func(args []any) { fmt.Println(args) })
host.PushEventInbound("MainView", "demo:event", "hello from go")
host.QueueAxonEvent("demo:progress", map[string]any{"step": 1})

// Store：与网页 AxonStore 共用同一张表
host.StoreWrite("docs-store", "k", "v")
v := host.StoreRead("docs-store", "k")

// 资产：登记字节/文件 → URL
url := axonmygo.FromBytes(data, "chart.png")
axonmygo.ReleaseAsset(url)

// 窗口：列表 / 状态 / 控制
labels := host.Labels()
state, err := host.WindowStateOf("main")
err = host.WindowControl("main", "maximize")
```

| 成员 | 说明 |
| --- | --- |
| `host.OnEvent(event, listener)` | 监听网页发来的事件；监听器在触发事件的 goroutine 里执行 |
| `host.PushEventInbound(web, event, args...)` / `host.QueueAxonEvent(event, args...)` | 向指定窗口推事件 / 在当前回包后推送 |
| `host.StoreRead(id, key)` / `host.StoreWrite(id, key, value)` | 读写与网页 `AxonStore` 共用的表；写会推 `setFromPeer` |
| `axonmygo.FromBytes(data, name)` / `FromFile(path)` / `ReleaseAsset(url)` / `AssetCount()` | 资产登记与释放，返回 URL（Windows 上是 `http://axon.localhost/asset/…`） |
| `host.Labels()` / `WindowStateOf(label)` / `WindowControl(label, op)` / `Screens()` | 窗口表 / 窗口状态 / 窗口控制 / 屏幕列表 |
| `host.Command(web, op, arg)` | 验收与测试页用的内部查询/控制入口 |

## 自检

MyGo 验证台在框架仓库 `hosts/go/mygo`（53 条零跳过）；跨语言协议一致性套件见
[多语言控制器](/guide/remote-controllers)。读数见[验证台读数](/notes/verified)。

</template>
</LangTabs>
