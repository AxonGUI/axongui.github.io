# 广播：一次调用打到所有窗口

<span class="channel-tag">宿主 → 所有窗口</span>

一个进程里可以开多个窗口。宿主侧可以把一次调用发给**所有还在的窗口**里同名对象的同名方法；
也可以直接在 JS 侧用 `AxonCross.broadcast()`（见[跨窗口交互](/examples/multi-window)）。宿主侧按语言分页签（Python / Rust / Go）。

它跟回主线程没有关系：回主线程管的是"在哪条线程执行"，广播管的是"发给谁"。

## 宿主侧

<LangTabs>
<template #python>

```python [controller.py]
from axon import Axon

# 所有窗口里的 DocsJS.note(...) 都会被调用；每个窗口一个 Future
futures = Axon.broadcast.DocsJS.note("hi from python")

for future in futures:          # 想等结果就取，不关心就跳过
    future.result(5)
```

Python 宿主通用。

</template>
<template #rust>

Tauri 宿主没有 Rust 侧的广播 API：Rust SDK 不提供 `AxonCross` / broadcast 的对应函数。一次打到所有窗口请用
JS 侧 `AxonCross.broadcast({ controller, func, args })`；从 Rust 控制器里要通知某个窗口，用
`axon_controller::js::call("窗口名对应的 JS 控制器", …)`（见[从宿主调 JS](/examples/py-to-js)）。

</template>
<template #go>

Go 宿主暂无宿主侧广播 API；一次打到所有窗口请用 JS 侧 `AxonCross.broadcast({ controller, func, args })`。
从 Go 控制器里通知主窗口可用 `axon.JSCall(...)`（见[从宿主调 JS](/examples/py-to-js)）；向指定窗口推事件用 `host.PushEventInbound(web, event, args...)`。

</template>
</LangTabs>

## JS 侧

JS 侧不需要特别写什么 —— 只要那个窗口里注册了同名控制器（这里是 `DocsJS`），就会收到调用：

```js twoslash [docs-js.js]
// @noErrors
import { Axon, AxonCall, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
import { AxonController } from "axon-gui";

AxonController.register("DocsJS", {
  note(text) {
    console.log("[广播收到]", text);   // 每个窗口都会打印一次
    return text;
  },
});
```

<LiveDemo id="broadcast" />

## 要点

- **不保证顺序**，也不做去重：每个窗口都会收到一次。
- **失败是独立的**：某个窗口的方法抛了异常，只影响它自己那份结果；按页签里的写法逐个检查。
- **窗口关掉就没有了**：广播只打给当前活着的窗口，不排队、不补发。
- **只给「所有窗口都该知道」的通知用**（比如主题切换、全局状态变化）；
  只发给某一个窗口时，点名调用那个窗口的 JS 控制器。

::: tip 相关
需要把调用送回宿主 UI 线程，用[回主线程](/examples/magicgui)。
:::
