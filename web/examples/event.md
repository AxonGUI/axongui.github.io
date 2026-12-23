# 事件：两个方向

<span class="channel-tag">双向</span>

调用有返回值，事件没有。适合「通知一声」的场景：按钮被点了、进度更新了、窗口加载完了。

事件名是任意字符串，参数是 JSON 数组。两个方向用的是两套 API，**分开写、别混**：

| 方向 | 发送方 | 接收方 |
| --- | --- | --- |
| JS → 宿主 | `AxonEvent.dispatchPYEvent({ type, args })` | Python：`AxonEvent.add_listener(type, fn)`（Rust 暂无公共订阅 API，见下） |
| 宿主 → JS | Python：`AxonEvent.dispatch_js_event(web, type, args)`；Rust：`js::call("AxonEvent", "dispatchEvent", …)` | `AxonEvent.addListener(type, fn)` |

窗口之间的广播（`AxonCross.emit`）也是宿主 → JS 方向，见[跨窗口交互](/examples/multi-window)。宿主侧代码分 Python / Rust 两档（Go 宿主见 [Go 控制器](/guide/controllers/go)），网页侧四种宿主通用。

## 方向一：JS → 宿主

```javascript [app.js]
import { AxonEvent } from "axon-gui";

// 只负责发：事件名 + 参数数组
AxonEvent.dispatchPYEvent({ type: "demo:pong", args: [1, 2, 3] });   // [!code highlight]
```

<LangTabs>
<template #python>

```python [controller.py]
import threading

from axon import AxonController, AxonEvent

@AxonController("MainView")
class DemoController:
    def __init__(self) -> None:
        self.pong_log: list[list] = []
        self._lock = threading.Lock()

        # 只负责收：事件名要和 JS 发的完全一致
        AxonEvent.add_listener("demo:pong", self._on_pong)           # [!code highlight]

    def _on_pong(self, *args) -> None:
        with self._lock:
            self.pong_log.append(list(args))
```

</template>
<template #rust>

Tauri 宿主暂不支持用户侧订阅 `AxonEvent.dispatchPYEvent`：宿主内建的 `AxonEvent` 控制器只负责测试总线（记录收到的 `dispatch_event`），Rust SDK 没有 `add_listener` 的对应 API。需要 JS → 宿主事件时请用 Python 宿主；Tauri 上可以反过来由 JS 直接调你的 Rust 控制器方法（`await Axon.Greeter.onPong(1, 2, 3)`），效果等价且能带返回值。

</template>
</LangTabs>

<LiveDemo id="eventJsToPy" />

Python 的监听器在工作线程里执行，**不要在里面做耗时操作**——要干活就丢队列或者用 `AxonMagicGUI.run` 回主线程。

## 方向二：宿主 → JS

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonEvent

# 只负责发：发给哪个窗口、事件名、参数
AxonEvent.dispatch_js_event("MainView", "demo:event", ["hello from python"])   # [!code highlight]
```

Python 的 `dispatch_js_event(web, type, args)`：第三个参数是一个列表，列表元素就是 JS 监听器收到的参数。

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::js;
use serde_json::json;

// 只负责发：发给哪个窗口、事件名、参数（发到 JS 侧的 AxonEvent.dispatchEvent）
js::call("AxonEvent", "dispatchEvent", vec![json!("demo:event"), json!("hello from rust")], 5000)
    .map_err(|e| axon_controller::InvokeError::typed("JSRuntimeError", e))?;
```

</template>
</LangTabs>

```javascript [app.js]
import { AxonEvent } from "axon-gui";

// 只负责收
function onEvent(text) {
  console.log("宿主说:", text);
}
AxonEvent.addListener("demo:event", onEvent);                    // [!code highlight]
```

<LiveDemo id="eventPyToJs" />

### 用事件推进度

一次性调用会一直等到结束；想让界面先看到中间状态，就在长任务里推事件：

<LangTabs>
<template #python>

```python [controller.py]
def stream(self, count: int = 4) -> dict:
    for i in range(count):
        AxonEvent.dispatch_js_event(
            WEB, "demo:progress", [{"step": i + 1, "total": count}]
        )
        time.sleep(0.15)
    return {"done": count}
```

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::js;
use serde_json::json;

#[axon]
fn stream(&self, count: i64) -> serde_json::Value {
    for i in 0..count {
        let _ = js::call(
            "AxonEvent",
            "dispatchEvent",
            vec![json!("demo:progress"), json!({"step": i + 1, "total": count})],
            5000,
        );
        std::thread::sleep(std::time::Duration::from_millis(150));
    }
    json!({"done": count})
}
```

</template>
</LangTabs>

```javascript [app.js]
AxonEvent.addListener("demo:progress", ({ step, total }) => {
  bar.style.width = `${(step / total) * 100}%`;
});
```

<LiveDemo id="stream" />

## 摘掉监听

`addListener` 返回的监听函数要留着，不然摘不掉：

```javascript [app.js]
const onProgress = (p) => render(p);
AxonEvent.addListener("demo:progress", onProgress);

// 页面卸载或不再需要时
AxonEvent.removeListener("demo:progress", onProgress);
```

Python 侧对应 `AxonEvent.remove_listener(type, fn)` 与 `AxonEvent.remove_all_listeners(type)`。

## 宿主内置事件

窗口本身也会发事件（各宿主支持的事件见[宿主能力矩阵](/guide/hosts#事件)，如 `loadFailed`、`windowClosed`、`windowCloseRequested`、`windowState`；Qt 与 pywebview 还提供页面级事件 `loadFinished`、`contextMenu`、`dragEnter`、`dragMove`、`drop`、`dragLeave`、`hide`、`show`），用法和自定义事件一样，接收方都在 JS：

```javascript [app.js]
AxonEvent.addListener("loadFinished", () => console.log("页面加载完成"));
```

其中 `loadFinished` 是「等页面里的 JS 报到之后」才发的，不会比你的监听器更早，见[架构与消息流](/guide/architecture#启动顺序)。

## 悬停看类型

`addListener()` 返回退订函数，回调参数就是发送方带过来的值。

```ts twoslash
import { AxonEvent } from "axon-gui";

const off: () => void = AxonEvent.addListener("demo:event", (text: string) => {
  console.log(text.toUpperCase());
});

off();
```

## 要点

- **两个方向两套 API**：`dispatchPYEvent` 是 JS 发，`dispatch_js_event` / `AxonCross.emit`（Python）与 `js::call("AxonEvent", "dispatchEvent", …)`（Rust）是宿主发；
- 事件名两端必须一字不差（`demo:pong` ≠ `demo:Pong`）；
- 参数只能是 JSON 能表示的东西；
- 监听器里别做耗时操作，也别抛异常（会只打日志，不会传回发送方）。
