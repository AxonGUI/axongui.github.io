# 魔法窗口：在主线程里调 Qt

<span class="channel-tag">宿主 → GUI · 主线程</span>

控制器方法**不跑在 Qt 主线程**上 —— 普通 `def` 在线程池里，`async def` 在 asyncio 事件循环里。
所以你不能在控制器里直接 `QMessageBox.information(...)` 或者改 `QLabel.setText(...)`：Qt 控件只能在主线程碰。

`AxonMagicGUI` 解决的就是这件事：把一段函数送回 Qt 主线程执行，结果用 `Future` 拿回来。
想在哪调就在哪调 —— 线程池里、事件循环里、定时器里都行。

**只有 PySide6 宿主有 `AxonMagicGUI`**（它依赖 Qt 的 `QApplication` 事件循环）；pywebview 宿主没有对应能力，
Tauri 宿主的宿主侧是 Rust、也没有 Qt 主线程。两个宿主的说明见下面「宿主侧」的 Rust / 备注。

## 宿主侧

<LangTabs>
<template #python>

```python [controller.py]
from PySide6.QtCore import QThread
from PySide6.QtWidgets import QApplication, QMessageBox

from axon import AxonController
from axon.hosts.pyside6 import AxonMagicGUI

@AxonController("MainView")
class DemoController:
    def ask(self) -> bool:
        def on_main() -> bool:
            # 这里已经在 Qt 主线程：任何 Qt 控件都能安全使用
            app = QApplication.instance()
            on_main_thread = QThread.currentThread() is app.thread()
            QMessageBox.information(None, "来自 Python", "这个弹窗在主线程里弹出")
            return on_main_thread

        # run() 返回 Future；.result(5) 等 5 秒
        return AxonMagicGUI.run(on_main).result(5)
```

Python 档只在 **PySide6** 宿主有效；pywebview 宿主没有 `AxonMagicGUI`（`AxonMagicGUI()` 需要 `QApplication`）。

</template>
<template #rust>

Tauri 的宿主侧是 Rust，没有 Qt 主线程，也没有 `AxonMagicGUI` 的对应 API。Rust 控制器里的阻塞工作不会卡住
Tauri 的 UI 线程；要操作窗口用 JS 侧的 `Axon.window()`，或者在 `src-tauri` 里用 Tauri 自己的窗口 API。

</template>
</LangTabs>

## 网页侧

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const onMainThread = await Axon.DemoController.ask();
```

<LiveDemo id="magicgui" />

这个「▶ 回到 Qt 主线程执行」按钮只在 PySide6 宿主里出现：`AxonMagicGUI` 是 Qt 专属能力，pywebview 与 Tauri 客户端不显示它。


::: warning 先初始化
建好 `QApplication` 之后要调用一次 `AxonMagicGUI()`，否则 `run()` 抛
`RuntimeError("init AxonMagicGUI first")`：

```python [main.py]
app = QApplication(sys.argv)
AxonMagicGUI()                 # 只需要一次
view = AxonGUI("MainView", url)
```
:::

## 要点

- **只在需要碰 Qt 对象时用**：纯计算、读写文件、发请求不需要绕主线程。
- **`run()` 是异步排队的**：它把函数丢进主线程的事件队列，结果通过 `Future` 拿；
  不关心结果可以不取，但不能指望它"立刻"执行。
- **`on_main` 里别阻塞**：`time.sleep`、同步网络请求会让整个界面卡住 —— 这段跑在主线程上。
- **`async def` 里想 await 它**：`await asyncio.wrap_future(AxonMagicGUI.run(on_main))`。

::: tip 相关
一次要把调用发给所有窗口，用[广播](/examples/broadcast)。
:::
