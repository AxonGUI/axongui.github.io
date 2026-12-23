# 调用宿主方法（Python / Rust）

<span class="channel-tag">JS → 宿主</span>

网页里的一个 `await Axon.Xxx.方法名(...)`，会真的调用宿主侧同名的方法，返回值再回到 JS。宿主侧代码有 **Python** 和 **Rust** 两档（Go 宿主见 [Go 控制器](/guide/controllers/go)）：Python 档同时适用于 PySide6 与 pywebview（两者共用同一套 `axon` Python 接口），Rust 档用于 Tauri。网页侧代码四种宿主通用。

## 宿主侧：先写方法

Python 档：方法就是普通方法，写在 `@AxonController` 装饰的类里，类名就是 JS 里用的控制器名。
Rust 档：同一个方法写成 `#[axon_controller::controller] impl` 里的同步方法，并用 `#[axon]` 标注。

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonController

@AxonController("MainView")          # 注册给窗口 MainView
class DemoController:
    def add(self, a: int, b: int) -> int:
        return a + b

    def with_kwargs(self, a: int, b: int = 0, label: str = "none") -> dict:
        return {"sum": a + b, "label": label}

    async def delayed(self, msg: str, ms: int = 300) -> str:
        import asyncio
        await asyncio.sleep(ms / 1000)
        return f"async:{msg}"

    def slow(self, ms: int = 1500) -> str:
        import time
        time.sleep(ms / 1000)
        return f"阻塞了 {ms}ms"

    def fail(self, reason: str = "demo") -> None:
        raise ValueError(f"Python 主动抛出的错误: {reason}")
```

Python 的同步方法跑在线程池里，`async def` 方法跑在独立的 asyncio 事件循环里，两者都不会卡住界面。

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::InvokeError;

struct DemoController;

#[axon_controller::controller]
impl DemoController {
    #[axon]
    fn add(&self, a: i64, b: i64) -> i64 {
        a + b
    }

    #[axon]
    fn with_kwargs(&self, a: i64, b: i64, label: String) -> serde_json::Value {
        serde_json::json!({"sum": a + b, "label": label})
    }

    #[axon]
    fn delayed(&self, msg: String, ms: u64) -> String {
        // Rust 控制器方法都是同步的：在线程里 sleep，不卡的仍是界面
        std::thread::sleep(std::time::Duration::from_millis(ms));
        format!("async:{msg}")
    }

    #[axon]
    fn slow(&self, ms: u64) -> String {
        std::thread::sleep(std::time::Duration::from_millis(ms));
        format!("blocked for {ms}ms")
    }

    #[axon]
    fn fail(&self, reason: String) -> Result<(), InvokeError> {
        Err(InvokeError::typed("ValueError", format!("raised in Rust: {reason}")))
    }
}
```

- 每个调用在宿主的工作线程里执行，不会卡住界面；Rust SDK 暂不支持 `async fn` 控制器方法（`delayed` 用同步 sleep 演示）。
- 参数类型走 `serde`：数字用 `i64` / `f64`，结构体用 `serde::Serialize` / `Deserialize` 或 `serde_json::Value`。
- `Result<T, InvokeError>` 的 `Err` 会变成 JS 侧 rejected promise；用 `InvokeError::typed("ValueError", …)` 带上错误类型。
- 控制器名就是结构体名（`DemoController`）；单独的方法可以用 `#[axon(name = "…")]` 换名字。

</template>
</LangTabs>

::: warning 两个名字别搞混
- **窗口名**：`@AxonController("MainView")` 的第一个参数，要和 `AxonGUI("MainView", ...)` 一致，决定这个控制器在哪个窗口里可用。不写则对所有窗口生效。
- **控制器名**：默认等于类名（这里就是 `DemoController`），JS 侧 `Axon.DemoController.xxx` 用的就是它。想改名写 `@AxonController("MainView", id="calc")`，JS 侧就变成 `Axon.calc.xxx`。
:::

## JS 侧：三种写法

同样的三个方法，取决于你要不要关键字参数和超时：

::: code-group

```js twoslash [位置参数]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const sum = await Axon.DemoController.add(2, 3);   // 5
```

```js twoslash [关键字参数 + 超时]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// [位置参数数组, 关键字参数, 超时毫秒]
const info = await Axon.DemoController.with_kwargs([1], { b: 2, label: "hi" });
// { sum: 3, label: "hi" }

// 只给超时也要把关键字参数占位成 {}
await Axon.DemoController.slow([1500], {}, 300);
```

```js twoslash [async 方法]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const text = await Axon.DemoController.delayed("hi", 300);   // "async:hi"
```

:::

判断规则：**第一个参数是数组、后面还跟着参数**才是打包写法（`[args], kwargs?, timeout?`）；只传一个数组时它就是一个普通的数组参数。

下面三个可以直接点的示例分别对应这三种写法（在 Axon 客户端里打开本页时出现）：

<LiveDemo id="call" />

<LiveDemo id="kwargs" />

<LiveDemo id="async" />

## 超时

第三个参数是超时毫秒数。超时后 JS 侧立刻收到 `Timeout Error`，但 **Python 里那次调用仍在继续跑**，不会被打断。

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// Python 要阻塞 1500ms，这里只等 300ms
try {
  await Axon.DemoController.slow([1500], {}, 300);
} catch (err) {
  console.error(err.message);   // Timeout Error, py not return in 300ms
}
```

<LiveDemo id="timeout" />

## 宿主抛异常

宿主侧的异常（Python 的 `raise`，或 Rust 的 `Err(InvokeError::typed(…))`）会变成 JS 的 rejected promise，`try/catch` 就能接住。

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
try {
  await Axon.DemoController.fail("manual");
} catch (err) {
  console.error(err.message);   // 演示里是 Python 宿主：这是宿主主动抛出的错误: manual
}
```

<LiveDemo id="error" />

## 悬停看类型

`AxonCall.call<T>()` 的 `T` 决定 `await` 之后的类型；载荷里的 `controller_id` / `func` / `args` 也都有类型。

```ts twoslash
import { AxonCall } from "axon-gui";

async function addTwo() {
  const sum = await AxonCall.call<number>({ controller_id: "DemoController", func: "add", args: [2, 3] });
  return sum.toFixed(1);
}
```

## 要点

- **一定要 `await`**：不 await 拿到的是 Promise，不是返回值。
- **方法名就是宿主侧的方法名**（Python 里的 `def` 名，Rust 里 `#[axon]` 标注的方法名），控制器名是类名（或显式写的名字）。
- **参数走 JSON**：能传数字、字符串、列表、字典；传不了文件句柄、类实例、lambda。
- **同步方法别写太久**：Python 同步方法占的是线程池（默认 CPU+4 条），阻塞太久会挤掉别的调用；长任务用 `async def`。Rust 控制器方法都是同步的，每个调用一个宿主线程。
- **超时不等于取消**：JS 那边报错了，Python 那边的活儿还在跑。
