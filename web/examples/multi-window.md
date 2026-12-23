# 跨窗口交互

一个 Axon 应用可以同时开好几个窗口（每个窗口在宿主里有一个名字）。窗口之间也能互相调：
A 窗口的 JS 可以调 B 窗口的 JS，也可以一次打到所有窗口。

::: tip 一句话
窗口之间没有直连的通道，所有跨窗口调用都经宿主的窗口表中转——因为只有宿主知道现在到底有哪些窗口活着。
:::

## 先分清两个名字

写跨窗口代码最容易踩的坑，是把**窗口名**和**控制器名**搞混：

| 名字 | 出现位置 | 例子 |
| --- | --- | --- |
| 窗口名 | 宿主创建窗口时指定的名字（开窗 API 的窗口名参数 / label） | `"charts"` |
| 控制器名 | `AxonController.register("Series", {...})` 的 id | `"Series"` |

```javascript
//                窗口名 ↓        控制器名 ↓
await AxonCross.web("charts").Series.reload("600s");
```

本文的窗口叫 `main` 和 `charts`，里面的控制器叫 `Shell`（宿主侧）和 `Series`（JS）——
**窗口名是小写的、指名「哪个页面」，控制器名是首字母大写的、指名「页面里的哪个对象」**。
两者不必相同，起名时故意错开，代码会好读很多。

## 三种用法

<LangTabs>
<template #python>

| 想要的效果 | JS 侧 | Python 侧 |
| --- | --- | --- |
| 问一下有哪些窗口 | `AxonCross.windows()` | `AxonCross.windows()` |
| 调指定窗口里的 JS 方法 | `AxonCross.web("charts").Series.reload()` | `AxonCross.call("charts", "Series", "reload")` |
| 一次打到所有窗口 | `AxonCross.broadcast({...})` | `AxonCross.broadcast("Toasts", "show", "已保存")` |
| 发事件给所有窗口 | `AxonCross.emit("theme:changed", "dark")` | `AxonCross.emit("theme:changed", "dark")` |
| 发事件给一个窗口 | `AxonCross.emitTo("charts", "theme:changed", "dark")` | `AxonCross.emit_to("charts", "theme:changed", "dark")` |

</template>
<template #rust>

| 想要的效果 | JS 侧 | Rust 侧（`axon_tauri_host::runtime`） |
| --- | --- | --- |
| 问一下有哪些窗口 | `AxonCross.windows()` | `runtime::windows()` |
| 调指定窗口里的 JS 方法 | `AxonCross.web("charts").Series.reload()` | `runtime::call_js("charts", "Series", "reload", vec![], 5_000)` |
| 一次打到所有窗口 | `AxonCross.broadcast({...})` | `runtime::broadcast_js("Toasts", "show", vec![], Default::default(), &[], 5_000)` |
| 发事件给所有窗口 | `AxonCross.emit("theme:changed", "dark")` | `runtime::emit("theme:changed", &[json!("dark")], &[])` |
| 发事件给一个窗口 | `AxonCross.emitTo("charts", "theme:changed", "dark")` | `runtime::emit_to("charts", "theme:changed", &[json!("dark")], 5_000)` |

</template>
<template #go>

| 想要的效果 | JS 侧 | Go 侧 |
| --- | --- | --- |
| 问一下有哪些窗口 | `AxonCross.windows()` | `host.Labels()` |
| 调指定窗口里的 JS 方法 | `AxonCross.web("charts").Series.reload()` | 用 JS 侧 `AxonCross`（Go 宿主暂无宿主侧跨窗口调用 API） |
| 一次打到所有窗口 | `AxonCross.broadcast({...})` | 用 JS 侧 `AxonCross.broadcast`（Go 宿主暂无宿主侧广播 API） |
| 发事件给所有窗口 | `AxonCross.emit("theme:changed", "dark")` | 遍历 `host.Labels()` 调 `host.PushEventInbound(web, "theme:changed", "dark")` |
| 发事件给一个窗口 | `AxonCross.emitTo("charts", "theme:changed", "dark")` | `host.PushEventInbound("charts", "theme:changed", "dark")` |

</template>
</LangTabs>

<AppOnly>

## 点一下试试（会真的再开一个窗口）

下面这些按钮不是动画演示：点第一个，真的会在你屏幕上再开一个 `charts` 窗口——
它打开的是一个**独立的演示页**（`/demo/cross-window.html`），不是说明书里的任何一页：
左边四个按钮、右边一列日志，专门用来看跨窗口调用往哪个方向走。
再点第二个，这条调用会穿过 Python 打到那个页面里——**两个窗口各显示自己那一半**。

<CrossInbox />

::: tip 两边一起看
`charts` 窗口里也有按钮：在那边点「回调主窗口」，这个页面上的「别的窗口调到我这里」会立刻多一条；
在这个页面点上面第二个按钮，`charts` 窗口的日志会多一条「收到 Peer.ping」。
:::

</AppOnly>

## 跨窗口调用示例

```js twoslash
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// 1. 开第二个窗口（名字就叫 charts）
const windows = await Axon.DemoController.cross_open();
// → ["AxonDocs", "charts"]

// 2. 点名调用它里面的 JS 控制器（那个页面注册了 Peer 与 DocsJS）
const reply = await AxonCross.web("charts").Peer.ping("来自 AxonDocs 的跨窗口调用");
// → { web: "charts", echo: "来自 AxonDocs 的跨窗口调用", at: "…" }

// 3. 一次打到所有窗口，逐窗口收结果
await AxonCross.broadcast({ controller: "DocsJS", func: "note", args: ["广播"] });

// 4. 发事件（谁监听谁处理，不等回执）
await AxonCross.emit("demo:cross", "事件：来自 AxonDocs");
```

<LiveDemo id="crossOpen" />

<LiveDemo id="crossCall" />

<LiveDemo id="crossBroadcast" />

<LiveDemo id="crossEmit" />

<LiveDemo id="crossClose" />

<AppOnly>

::: tip 看两个窗口
点开 `charts` 窗口再点上面第二个按钮：`charts` 那边会立刻多一条日志
（`DocsJS.note` 被调用了），本站这边显示的是回执。
:::

</AppOnly>

## 调指定窗口

假设 `main` 窗口想通知 `charts` 窗口重新拉数据。

<HostTabs>
<template #pyside6>

```python [main.py]
from PySide6.QtWidgets import QApplication
from axon.hosts.pyside6 import AxonGUI, AxonMagicGUI

app = QApplication([])
AxonMagicGUI()
main = AxonGUI("main", "http://127.0.0.1:5173/")
charts = AxonGUI("charts", "http://127.0.0.1:5173/charts.html")   # [!code highlight]
```

</template>
<template #pywebview>

```python [main.py]
from axon.hosts.pywebview import PyWebviewHost

host = PyWebviewHost("http://127.0.0.1:5173/")
host.open_window("main", "http://127.0.0.1:5173/")
host.open_window("charts", "http://127.0.0.1:5173/charts.html")   # [!code highlight]
host.run()
```

</template>
<template #tauri>

```rust [src-tauri/src/main.rs]
use axon_tauri_host::builder;
use tauri::WebviewWindowBuilder;

fn main() {
    builder(vec![Box::new(Greeter)], "web")
        .setup(|app| {
            // 窗口由宿主创建；label 就是窗口名
            WebviewWindowBuilder::new(app, "charts", tauri::WebviewUrl::App("charts.html".into()))
                .title("charts")
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tauri 启动失败");
}
```

</template>
<template #mygo>

```go [main.go]
import (
	axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Greeter{})
if err != nil {
	panic(err)
}
mygo.App.WhenReady(func() {
	host.OpenWindow("main", mygo.WindowOptions{URL: "/", Title: "main", Width: 900, Height: 600})
	host.OpenWindow("charts", mygo.WindowOptions{
		URL: axonmygo.FrontendURL("charts.html"), Title: "charts", Width: 900, Height: 600,
	})
})
if err := mygo.App.Run(); err != nil {
	panic(err)
}
```

</template>
</HostTabs>

```javascript [charts.html]
// charts 窗口里：注册一个 JS 控制器，别人就能调它
import { AxonController } from "axon-gui";

AxonController.register("Series", {
  reload(range = "1d") {
    return loadSeries(range); // 返回 Promise 也行
  },
});
```

```javascript [main.html]
// main 窗口里：调 charts 窗口的 Series.reload()
import { AxonCross } from "axon-gui";

await AxonCross.web("charts").Series.reload("600s");
```

写法跟 `Axon.xxx` 一样：位置参数直接摊开；要 kwargs / 超时就用打包写法
`Series.reload([args], { kwargs }, timeoutMs)`。

也可以显式写全：

```javascript [main.html]
const value = await AxonCross.call({
  web: "charts",          // 窗口名
  controller: "Series",   // 控制器名
  func: "reload",
  args: ["600s"],
  timeout: 5000,
});
```

## 一次打到所有窗口

「所有人都刷新一下」这种，用广播。每个窗口各自返回结果，**一个窗口失败不影响别的**。

```javascript [main.html]
import { AxonCross, AxonChannels } from "axon-gui";

const results = await AxonCross.broadcast({
  controller: "Toasts",
  func: "show",
  args: ["配置已保存"],
  exclude: [AxonChannels.AxonEnv.web_name],   // 不用发给自己就不发
});

for (const item of results) {
  if (!item.ok) console.warn(item.web, "没收到:", item.error);
}
```

<LangTabs>
<template #python>

```python [main.py]
from axon import AxonCross

futures = AxonCross.broadcast("Toasts", "show", "配置已保存")

# 一次等齐，单个窗口失败只记在它自己那条结果里
for item in AxonCross.results(futures, timeout=5):
    if not item["ok"]:
        print(f"{item['web']} 没收到: {item['error']}")
```

</template>
<template #rust>

Tauri 宿主没有 Rust 侧的跨窗口广播 API：用 JS 侧 `AxonCross.broadcast({ controller, func, args })`；或由 Rust 控制器用 `axon_controller::js::call("Toasts", "show", vec![...], 5000)` 调主窗口的 JS 控制器（`js::call` 的推送目标是 `main` 窗口）。

</template>
<template #go>

Go 宿主暂无宿主侧跨窗口广播 API：用 JS 侧 `AxonCross.broadcast({ controller, func, args })`；或由 Go 控制器用 `axon.JSCall("Toasts", "show", []any{"配置已保存"}, 5*time.Second)` 调主窗口的 JS 控制器。

</template>
</LangTabs>

## 事件

事件是「只通知、不要返回值」，比调用更轻。**两个方向各写各的，别混在一起**——

### 方向一：JS 触发 → 宿主监听

典型场景：用户在 `charts` 窗口点了「导出」，`main` 窗口的宿主侧后端要记一笔。

```javascript [charts.html]
import { AxonEvent } from "axon-gui";

// JS 这一侧只负责「发」
AxonEvent.dispatchPYEvent({ type: "series:exported", args: ["600s", 1280] });   // [!code highlight]
```

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonController, AxonEvent

@AxonController("main")
class Shell:
    def __init__(self) -> None:
        # Python 这一侧只负责「收」
        AxonEvent.add_listener("series:exported", self._on_exported)           # [!code highlight]

    def _on_exported(self, range: str, points: int) -> None:
        print(f"导出了 {range}，{points} 个点")
```

</template>
<template #rust>

Tauri 宿主暂不支持用户侧订阅 `AxonEvent.dispatchPYEvent`（Rust SDK 没有 `add_listener` 的对应 API）；需要 JS → 宿主事件时改用其它语言页签的宿主，或让 JS 直接调 Rust 控制器方法（`await Axon.Shell.on_exported("600s", 1280)`）。

</template>
<template #go>

```go [main.go]
host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &Shell{})
if err != nil {
	panic(err)
}
host.OnEvent("series:exported", func(args []any) {
	fmt.Println("导出事件", args)
})
```

</template>
</LangTabs>

### 方向二：宿主触发 → JS 监听

典型场景：后端拉完数据，通知所有窗口换主题、或者只通知 `charts` 刷新。

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonCross

AxonCross.emit("theme:changed", "dark")                       # 所有窗口的 JS 都会收到
AxonCross.emit_to("charts", "series:reloaded", "600s")        # 只发给 charts 窗口
```

</template>
<template #rust>

Tauri 宿主没有 Rust 侧的 `AxonCross.emit` / `emit_to`（跨窗口事件）；用 JS 侧 `AxonCross.emit(...)`，或对主窗口 `axon_controller::js::call("AxonEvent", "dispatchEvent", vec![serde_json::json!({"type": "theme:changed", "args": ["dark"]})], 5000)`。

</template>
<template #go>

```go [main.go]
for _, web := range host.Labels() {
	host.PushEventInbound(web, "theme:changed", "dark")          // 所有窗口
}
host.PushEventInbound("charts", "series:reloaded", "600s")       // 只发给 charts 窗口
```

</template>
</LangTabs>

```javascript [charts.html]
import { AxonEvent } from "axon-gui";

// JS 这一侧只负责「收」
AxonEvent.addListener("theme:changed", (theme) => applyTheme(theme));
AxonEvent.addListener("series:reloaded", (range) => loadSeries(range));
```

::: warning 记法
`AxonCross.emit` / `emitTo` 的事件只到达 **JS 监听器**（JS 侧与宿主侧都能发）。
反过来（JS → 宿主）用 `AxonEvent.dispatchPYEvent({ type, args })`，两边不要混着写。
:::

## 悬停看类型

`AxonCross.call()` 是「点名调用」，`windows()` 拿当前窗口列表，`broadcast()` 返回每个窗口一份结果。

```ts twoslash
import { AxonCross } from "axon-gui";

async function pingCharts() {
  const reply = await AxonCross.call({ web: "charts", controller: "Peer", func: "ping", args: ["hi"] });
  const open = await AxonCross.windows();
  return { reply, open };
}
```

## 窗口表与生命周期

`AxonCross.windows()`（JS / Python 都一样）返回**现在还开着**的窗口名。

窗口一被宿主建出来就在表里，但这不代表它页面里的控制器已经注册好：页面完成 `AxonInit()` 并通知宿主之前，这个窗口处于**未就绪**状态。对未就绪窗口点名调用（`AxonCross.call` / `web()` / `emit_to`，或宿主侧 `call_js` 等）会**立即失败**并写明原因（``AxonWindowNotReadyError: 窗口 `charts` 还没有就绪（页面还没有完成 AxonInit）``），不会等到超时；`broadcast` 仍会打到其它已就绪窗口，未就绪的那一项返回 `{web: "charts", ok: false, error: "AxonWindowNotReadyError: …"}`；`emit` 跳过未就绪窗口、不计入 `count`。先等对方回一次话（例如轮询调一次它的方法）再正式调用。

各宿主是同一套行为；JS 侧收到的这些宿主错误都是 `AxonRemoteError`，`message` 以 `AxonWindowNotReadyError: …` 或 `AxonNotConnectedError: …` 开头。

窗口关闭时会自动从表里摘掉；对已经关掉的窗口发起调用会立刻失败，而不是一直挂着：

```
AxonNotConnectedError: web `charts` not found
```

想在 JS 里开新窗口，让宿主帮你开：

<HostTabs>
<template #pyside6>

```python [controller.py]
@AxonController("main")
class Shell:
    def open_window(self, web_name: str, url: str) -> bool:
        from axon import AxonCross
        from axon.hosts.pyside6 import AxonGUI

        if AxonCross.has(web_name):
            return False
        window = AxonGUI(web_name, url)
        window.show()
        return True
```

</template>
<template #pywebview>

```python [controller.py]
@AxonController("main")
class Shell:
    def __init__(self, host) -> None:
        self.host = host

    def open_window(self, web_name: str, url: str) -> bool:
        if self.host.has_window(web_name):
            return False
        self.host.open_window(web_name, url)
        return True
```

</template>
<template #tauri>

窗口只能由宿主创建：在 `.setup(|app| { … })` 里用 `tauri::WebviewWindowBuilder::new(app, name, url)`，或把 `AppHandle` 存进 Rust 控制器再调。JS 侧用 `AxonCross.windows()` 查当前窗口；Rust 控制器可用 `axon_tauri_host::runtime::{open_window, close_window, call_js}`。

</template>
<template #mygo>

```go [main.go]
func (s *Shell) Open_window(webName, url string) bool {
	for _, web := range s.host.Labels() {
		if web == webName {
			return false
		}
	}
	s.host.OpenWindow(webName, mygo.WindowOptions{URL: url, Title: webName, Width: 900, Height: 600})
	return true
}
```

Go 控制器持有 `host` 引用，调用 `host.OpenWindow` 开窗；`host.Labels()` 查当前窗口。

</template>
</HostTabs>

## 超时与错误

- **超时单位看页签**：JS 侧的 `timeout` 单位是**毫秒**；宿主侧按对应语言 API 的单位传（页签示例里已标出）。
- 目标窗口里的异常会原样传回调用方：JS 侧是 rejected Promise，宿主侧按语言以异常/`Err`/`error` 返回。
- 广播里某个窗口超时/报错只影响它自己那条结果。

::: warning 别写成环
A → B → A 这种「回头调」是可以的（不会互相卡死），但别写出不带出口的递归：
每次跨窗口调用都是真实的往返，环会一直转下去。要传递结果就一路 return 回去。
:::

## 跨窗口共享状态

如果需求是「两个窗口看到同一份数据」，不要用调用硬凑，用共享 Store：

```javascript [main.html]
import { AxonStore } from "axon-gui";

AxonStore.shared.set("theme", "dark"); // 所有窗口的 shared 都会更新
```

细节见 [跨端 Store](/examples/store)。
