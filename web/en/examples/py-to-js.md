# Calling JS from the host

<span class="channel-tag">host → JS</span>

The other direction is just as simple: register a plain object in the page, then call it from the host with the SDK for its language. Host-side code is split into language tabs (Python / Rust / Go); the web-side code is the same on every host.

## JS side: register an object

```js twoslash [docs-js.js]
// @noErrors
import { Axon, AxonCall, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
// docs-js.js
import { AxonController } from "axon-gui";

AxonController.register("DocsJS", {
  value: 7,

  mirror(payload) {                     // a plain method
    return { mirrored: payload, at: Date.now() };
  },

  async sleepEcho(payload, ms = 300) {  // async methods work too
    await new Promise((r) => setTimeout(r, ms));
    return payload;
  },
});
```

`DocsJS` is the name the host will use.

## Host side: collect the result

<LangTabs>
<template #python>

```python [controller.py]
from axon import Axon

# MainView in Axon("MainView") is the window name; it must match the host's window name
js = Axon("MainView").DocsJS

# call and wait for the result (seconds); on timeout it raises instead of hanging forever
result = js.mirror({"hello": "from python"}).result(5)
print(result)          # {'mirrored': {'hello': 'from python'}, 'at': 1732...}

# async methods are called the same way
js.sleepEcho("hi", 200).result(5)
```

Inside `async def` you can simply `await`:

```python [controller.py]
result = await js.mirror({"hello": "from python"})
```

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::{js, InvokeError};
use serde_json::json;

// call and wait for the result (milliseconds); on timeout it returns Err instead of hanging forever
fn call_js() -> Result<(), InvokeError> {
    let result = js::call("DocsJS", "mirror", vec![json!({"hello": "from rust"})], 5000)
        .map_err(|e| InvokeError::typed("JSRuntimeError", e))?;
    let echoed = js::call("DocsJS", "sleepEcho", vec![json!("hi"), json!(200)], 5000)
        .map_err(|e| InvokeError::typed("JSRuntimeError", e))?;
    Ok(())
}
```

Rust controller methods are synchronous: `js::call` blocks the current host worker thread until the
reply arrives or the timeout expires; a timeout or a JS exception comes back as `Err(String)` (map it
with `InvokeError::typed("JSRuntimeError", …)` to relay it to JS). Use
`js::call_with_kwargs(controller_id, prop, args, kwargs, timeout_ms)` for keyword arguments.

</template>
<template #go>

```go [main.go]
import (
	"time"

	axon "github.com/AxonGUI/Axon/sdk/go"
)

// Call and wait for the result (a time.Duration); on timeout it returns an error instead of hanging forever
result, err := axon.JSCall("DocsJS", "mirror", []any{map[string]any{"hello": "from go"}}, 5*time.Second)
if err != nil {
	return err
}
echoed, err := axon.JSCall("DocsJS", "sleepEcho", []any{"hi", 200}, 5*time.Second)
if err != nil {
	return err
}
_ = result
_ = echoed
```

In the Go host each request runs on its own goroutine; `JSCall` blocks the current goroutine until the reply or timeout. `JSCallWithKwargs(controller, prop, args, kwargs, timeout)` is the keyword-argument form; these calls require `host.JSInstall()` to have run at host startup.

</template>
</LangTabs>

<LiveDemo id="pyToJs" />

## Reading and writing JS attributes

<LangTabs>
<template #python>

```python [controller.py]
value = Axon("MainView").DocsJS.value.get(5)     # read
Axon("MainView").DocsJS.value = 99               # write
```

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
use axon_controller::{js, InvokeError};
use serde_json::json;

let value = js::get("DocsJS", "value", 5000)
    .map_err(|e| InvokeError::typed("JSRuntimeError", e))?;      // read
js::set("DocsJS", "value", json!(99), 5000)
    .map_err(|e| InvokeError::typed("JSRuntimeError", e))?;      // write
```

</template>
<template #go>

```go [main.go]
value, err := axon.JSGet("DocsJS", "value", 5*time.Second)   // read
_, err = axon.JSSet("DocsJS", "value", 99, 5*time.Second)   // write
_ = value
_ = err
```

</template>
</LangTabs>

<LiveDemo id="pyToJsProperty" />

## Hover to see the types

Whatever object you pass to `AxonController.register()` becomes the host's API — method signatures included.

```ts twoslash
import { AxonController } from "axon-gui";

const DocsJS = {
  value: 7,
  mirror(payload: { hello: string }, label = "docs") {
    return { mirrored: true, payload, label, at: Date.now() };
  },
};

AxonController.register("DocsJS", DocsJS);
```

## Key points

- **Collect the result**: use the form shown in your language tab; without collecting it the JS return value is dropped and you never see the error either.
- **The window name must match**: the target window name must equal the name used when the host opened the window, otherwise you get `web 'MainView' not found`.
- **Errors thrown in JS arrive on the host side** as an exception / `Err` / `error`, depending on the language.
- **Host → JS only works while the window is alive**; calling before the page finishes loading fails.
  If you need to wait, use the `loadFinished` event — see [Events](/en/examples/event).
