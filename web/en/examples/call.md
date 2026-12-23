# Calling host methods

<span class="channel-tag">JS → host</span>

A single `await Axon.Xxx.method(...)` in the page really calls the method with that name on the host,
and the return value travels back to JS. Host-side code is split into language tabs (Python / Rust / Go);
the web-side code is the same on every host.

## Host side: write the method first

Pick the tab for your host language: the method name is the name used from JS, and the controller name defaults to the class or struct name.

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
<template #go>

```go [main.go]
package main

import (
	"fmt"
	"time"

	axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"
	"github.com/egoist/mygo"
)

type DemoController struct{}

func (d *DemoController) Add(a, b int) int { return a + b }

func (d *DemoController) With_kwargs(a int, b int, label string) map[string]any {
	return map[string]any{"sum": a + b, "label": label}
}

func (d *DemoController) Delayed(msg string, ms int) string {
	time.Sleep(time.Duration(ms) * time.Millisecond)
	return "async:" + msg
}

func (d *DemoController) Slow(ms int) string {
	time.Sleep(time.Duration(ms) * time.Millisecond)
	return fmt.Sprintf("blocked for %dms", ms)
}

func (d *DemoController) Fail(reason string) error {
	return fmt.Errorf("raised in Go: %s", reason)
}

func main() {
	host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &DemoController{})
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

- Each call runs in its own goroutine and does not block the UI; Go has no `async def` split — `Delayed` uses `time.Sleep` to demonstrate a blocking call.
- Method names lowercase the first letter (`With_kwargs` → `with_kwargs`); rename a property with `axon:"name"`.
- A method returning `error` becomes a rejected promise on the JS side.

</template>
</LangTabs>

::: warning Two names that are easy to confuse
- **Window name**: the window this controller is available in, determined by the name given when the host registers or opens the window.
- **Controller name**: defaults to the class / struct name (here `DemoController`), which is what `Axon.DemoController.xxx` refers to.

<LangTabs>
<template #python>

The first argument of `@AxonController("MainView")` is the window name and must match `AxonGUI("MainView", ...)`; omit it to make the controller available to every window. To rename it, write `@AxonController("MainView", id="calc")` and use `Axon.calc.xxx` from JS.

</template>
<template #rust>

The controller name of `#[axon_controller::controller]` defaults to the struct name; the host creates windows, and the window name is the `WebviewWindow` label.

</template>
<template #go>

The controller name defaults to the struct type name; the window name is the `label` passed to `OpenWindow(label, …)`, and controllers are registered with the host through `axonmygo.New(webRoot, controllers...)`.

</template>
</LangTabs>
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

An exception on the host side (a language error such as Python `raise`, Rust `Err(InvokeError::typed(…))` or Go `error`) becomes a rejected promise on the JS side, so `try/catch` receives it.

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
- **The method name is the host method name** (the method name in your language tab); the controller name is the class / struct name (or the explicit name you gave it).
- **Arguments travel as JSON**: numbers, strings, lists and dicts are fine; file handles, class
  instances and lambdas are not.
- **Do not block a host method for long**: each call occupies a host worker thread or goroutine; split long tasks into async/background work for your host language.
- **A timeout is not a cancellation**: JS gives up, the host keeps working.
