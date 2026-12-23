---
layout: home

hero:
  name: Axon
  text: Host + Web
  tagline: One window, running a Python, Rust or Go host and a web page side by side — both directions can call methods, read and write properties, and send events.
  actions:
    - theme: brand
      text: Quickstart
      link: /en/guide/quickstart
    - theme: alt
      text: See a real call
      link: /en/examples/call
    - theme: alt
      text: GitHub
      link: https://github.com/AxonGUI/Axon

features:
  - title: No new frontend framework to learn
    details: Vue, React, Svelte, or a hand-written HTML page. If it runs in a browser, it runs in an Axon window.
  - title: Both sides read like local calls
    details: "`await Axon.Calc.add(2, 3)` in JS, `DocsJS.mirror(x)` from the host — the framework moves the bytes."
  - title: One page, two shapes
    details: The same page is a desktop app inside an Axon window, and a plain static site in a browser. No code changes.
---

## What this project is for

Building a desktop UI has always been awkward: Qt widgets are slow to draw and slow to change, and using web tech means wiring up a communication layer yourself.

Axon splits it as: **The host (Python, Rust or Go) owns logic and system access, the web page owns the UI**, with a bidirectional channel in between.

- The page needs a computation → `await Axon.Calc.add(2, 3)`; the host's `add` runs and the result comes back to JS.
- The host needs to update the UI → the host calls `DocsJS.render(data)` in the page.

## One line per direction

**JS calling the host** — define an ordinary method in the host, using the tab for your language:

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonController

@AxonController("MainView")
class Calc:
    def add(self, a: int, b: int) -> int:
        return a + b
```

</template>
<template #rust>

```rust [controller.rs]
use axon_controller as axon;

struct Calc;

#[axon::controller]
impl Calc {
    #[axon]
    pub fn add(&self, a: i64, b: i64) -> i64 {
        a + b
    }
}
```

</template>
<template #go>

```go [main.go]
type Calc struct{}

func (c *Calc) Add(a, b int) int { return a + b }
```

</template>
</LangTabs>

Call it from JS:

```js [app.js]
import { Axon, AxonInit } from "axon-gui";

await AxonInit();                       // wait for the channel
const sum = await Axon.Calc.add(2, 3);  // 5
```

**The host calling JS** — expose a plain object in the page:

```js [docs-js.js]
import { AxonController } from "axon-gui";

AxonController.register("DocsJS", {
  mirror(payload) {
    return { mirrored: payload, at: Date.now() };
  },
});
```

Call it from the host:

<LangTabs>
<template #python>

```python [controller.py]
from axon import Axon

result = Axon("MainView").DocsJS.mirror({"hello": "world"}).result(5)
```

</template>
<template #rust>

```rust [controller.rs]
use axon_controller::js;

js::call("DocsJS", "mirror", vec![serde_json::json!({"hello": "world"})], 5000)?;
```

</template>
<template #go>

```go [main.go]
result, err := axon.JSCall("DocsJS", "mirror", []any{map[string]any{"hello": "world"}}, 5*time.Second)
```

</template>
</LangTabs>

## Where to go next

| What you want to do | Read this |
| --- | --- |
| Install and open a first window | [Quickstart](/en/guide/quickstart) |
| Understand how a message travels | [Architecture & message flow](/en/guide/architecture) |
| Use it as a plain web page only | [This docs site](/en/projects/docs-site) |
| Copy a complete example | [Calling the host](/en/examples/call) |

## This documentation is itself an example

This site ships as a desktop client built with Axon ([download](https://github.com/AxonGUI/axongui.github.io/releases/latest)). Opened in that client, every example page grows a "Run this example" button that really calls the host controller and lists what crossed the wire in both directions. Opened in a browser, there are no buttons — just a normal document.

<LiveDemo id="call" />
