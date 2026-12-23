# Reading and writing host attributes

<span class="channel-tag">JS → host</span>

`Axon.Xxx.name` in JS is not a plain property access — it is a cross-process read. So **reads need
`await`, writes do not wait**.

Host-side code is split into language tabs (Python / Rust / Go); the web-side code is the same on every host.

## Host side: just an attribute

<LangTabs>
<template #python>

```python [controller.py]
# controller.py
from axon import AxonController

@AxonController("MainView")
class DemoController:
    counter: int = 0          # class or instance attribute, both work

    def get_counter(self) -> int:
        return self.counter
```

</template>
<template #rust>

```rust [src-tauri/src/main.rs]
struct DemoController {
    counter: i64,
}

#[axon_controller::controller]
impl DemoController {
    #[axon(get = "counter")]
    fn counter(&self) -> i64 {
        self.counter
    }

    #[axon(set = "counter")]
    fn set_counter(&mut self, value: i64) {
        self.counter = value;
    }

    #[axon]
    fn get_counter(&self) -> i64 {
        self.counter
    }
}
```

Rust has no automatic attributes: reads go through a method marked `#[axon(get = "counter")]`, writes
through `#[axon(set = "counter")]` taking one parameter. The attribute name is the string in `get` /
`set`.

</template>
<template #go>

```go [main.go]
type DemoController struct {
	Counter int `axon:"counter"`
}

func (d *DemoController) Get_counter() int {
	return d.Counter
}
```

Exported Go fields become properties automatically (the first letter is lowercased by default; use `axon:"counter"` to name it explicitly); a method returning `error` rejects the promise on the JS side.

</template>
</LangTabs>

## JS side: await the read, assign the write

```js twoslash [app.js]
// @noErrors
import { AxonCall, AxonController, AxonCross, AxonEvent, AxonStore } from "axon-gui";
const WEB = "MainView";
// ---cut---
import { Axon, AxonInit } from "axon-gui";

await AxonInit();

// read: one round trip, so it must be awaited
const before = await Axon.DemoController.counter;   // 0

// write: send and forget, no waiting for the host
Axon.DemoController.counter = 42;

// read again after a moment to confirm the host really changed
const after = await Axon.DemoController.get_counter();   // 42
```

<LiveDemo id="property" />

## Why reading is asynchronous

`Axon.DemoController.counter` gives you a "value will arrive later" object in JS: the framework has to
send the request to the host and wait for the current value.

- `console.log(Axon.DemoController.counter)` shows an object, not the value;
- `await Axon.DemoController.counter` gives you the actual number.

## When a write takes effect

A write returns as soon as it is sent. It reaches the host in the same order as any later calls, so the
usual pattern is:

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
Axon.DemoController.counter = 42;
const now = await Axon.DemoController.get_counter();   // always 42
```

If you need proof the write succeeded (say the host might reject it), call an explicit method and treat its
return value as the receipt.

## Hover to see the types

`getVar<T>()` returns `T` directly (reading a property is still a round trip).

```ts twoslash
import { AxonCall } from "axon-gui";

async function bump() {
  const n = await AxonCall.getVar<number>({ controller_id: "DemoController", var_name: "counter" });
  return n + 1;
}
```

## Key points

- **The attribute must exist**: reading a name the host does not have fails (no such Python attribute, no `get = "…"` method in Rust, or no such exported field in Go).
- **JSON types only**: numbers, strings, booleans, `None` / `null`, arrays, objects.
- **Do not do heavy work in attributes**: attribute reads run on a host worker thread; slow logic belongs in a method.
- Attributes are for state; when you need parameters or a structured return, a method is clearer.
