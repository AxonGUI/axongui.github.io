# Calling host methods (Python / Rust)

<span class="channel-tag">JS → host</span>

A single `await Axon.Xxx.method(...)` in the page really calls the method with that name on the host,
and the return value travels back to JS. Host-side code has **Python** and **Rust** tabs: Python
covers both PySide6 and pywebview (they share the same `axon` Python API), Rust is for Tauri. Web-side
code is the same on all three hosts.

## Host side: write the method first

Python tab: a method is just an ordinary method on a class decorated with `@AxonController`; the class
name is the controller name used from JS.
Rust tab: the same method is a synchronous method in an `#[axon_controller::controller] impl` block,
marked `#[axon]`.

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonController

@AxonController("MainView")          # registers for the window MainView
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
        return f"blocked for {ms}ms"

    def fail(self, reason: str = "demo") -> None:
        raise ValueError(f"raised on purpose in Python: {reason}")
```

Python synchronous methods run on a worker pool and `async def` methods run on a dedicated asyncio
event loop; neither blocks the UI.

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
        // Rust controller methods are synchronous: sleeping here runs on a worker thread,
        // so the UI still stays responsive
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

- Each call runs on a host worker thread and does not block the UI; the Rust SDK does not support
  `async fn` controller methods yet (`delayed` demonstrates a synchronous sleep).
- Parameter types go through `serde`: numbers as `i64` / `f64`, structs as `serde::Serialize` /
  `Deserialize` or `serde_json::Value`.
- An `Err(InvokeError::typed("ValueError", …))` from a `Result<T, InvokeError>` method becomes a
  rejected promise on the JS side.
- The controller name is the struct name (`DemoController`); rename a single method with
  `#[axon(name = "…")]`.

</template>
</LangTabs>

::: warning Two names that are easy to confuse
- **Window name**: the first argument of `@AxonController("MainView")`. It must match
  `AxonGUI("MainView", ...)` and decides which window can reach this controller. Omit it to make the
  controller available to every window.
- **Controller name**: defaults to the class name (here `DemoController`), which is what
  `Axon.DemoController.xxx` refers to. To rename it, write `@AxonController("MainView", id="calc")` and
  use `Axon.calc.xxx` from JS.
:::

## JS side: three ways to call

The same three methods, depending on whether you need keyword arguments or a timeout:

::: code-group

```js twoslash [positional]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const sum = await Axon.DemoController.add(2, 3);   // 5
```

```js twoslash [kwargs + timeout]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// [positional args, keyword args, timeout in ms]
const info = await Axon.DemoController.with_kwargs([1], { b: 2, label: "hi" });
// { sum: 3, label: "hi" }

// a timeout with no kwargs still needs the empty {}
await Axon.DemoController.slow([1500], {}, 300);
```

```js twoslash [async method]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const text = await Axon.DemoController.delayed("hi", 300);   // "async:hi"
```

:::

The rule: **the first argument is an array *and* more arguments follow** → packed form
(`[args], kwargs?, timeout?`); a lone array is just an ordinary array argument.

The three clickable demos below match the three forms above (they appear when this page is opened in
the Axon client):

<LiveDemo id="call" />

<LiveDemo id="kwargs" />

<LiveDemo id="async" />

## Timeout

The third value is a timeout in milliseconds. When it fires, JS immediately gets `Timeout Error`, but the
**host call keeps running** — it is not cancelled.

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// The host blocks for 1500ms, we only wait 300ms
try {
  await Axon.DemoController.slow([1500], {}, 300);
} catch (err) {
  console.error(err.message);   // Timeout Error, py not return in 300ms
}
```

<LiveDemo id="timeout" />

## The host raising an exception

An exception on the host side (Python `raise`, or Rust `Err(InvokeError::typed(…))`) becomes a rejected
promise on the JS side, so `try/catch` receives it.

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
try {
  await Axon.DemoController.fail("manual");
} catch (err) {
  console.error(err.message);   // in the Python demo host: raised on purpose in the host: manual
}
```

<LiveDemo id="error" />

## Hover to see the types

`AxonCall.call<T>()` — `T` decides what `await` gives you; the payload fields are typed too.

```ts twoslash
import { AxonCall } from "axon-gui";

async function addTwo() {
  const sum = await AxonCall.call<number>({ controller_id: "DemoController", func: "add", args: [2, 3] });
  return sum.toFixed(1);
}
```

## Key points

- **Always `await`**: without it you get a Promise, not the return value.
- **The method name is the host method name** (the Python `def` name, or the method marked `#[axon]`
  in Rust); the controller name is the class / struct name (or the explicit `id=` given to the
  decorator).
- **Arguments travel as JSON**: numbers, strings, lists and dicts are fine; file handles, class
  instances and lambdas are not.
- **Keep synchronous methods short**: Python synchronous methods occupy the worker pool (CPU+4
  threads); long tasks belong in `async def`. Rust controller methods are all synchronous; each call
  gets a host worker thread.
- **A timeout is not a cancellation**: JS gives up, Python keeps working.
