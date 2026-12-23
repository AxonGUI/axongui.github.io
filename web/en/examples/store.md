# Store: shared key-value

<span class="channel-tag">both directions</span>

One key/value table shared by the host and the page. JS writes it and the host can read it; the host changes it and JS
sees the change.

It is meant for state both sides need: the current user, the selected item, settings. **Reads hit a local
cache, only writes send a message**, which is why reading is a synchronous `get()` with no round trip.

## Host side

<LangTabs>
<template #python>

```python [controller.py]
from axon import AxonStore

WEB = "MainView"

# get a store (same name means the same store; creating it again is idempotent)
store = AxonStore("docs-store", WEB)

store.set("user", "travis")          # write: synchronised to pages holding a store of the same name
print(store.get("user"))             # read: local cache, returns immediately

# the property style works too
store.prop("theme").set("dark")
print(store.prop("theme").value)
```

</template>
<template #rust>

The Tauri host keeps a store table under the same `__AxonStore_<id>__` controller name, but the Rust SDK
does not expose a host-side read/write API yet. `AxonStore` on the JS side keeps working; to take part
from the host side route it through a Rust controller method / property, or use another host tab.

</template>
<template #go>

```go [main.go]
host, err := axonmygo.New(axonmygo.WebRootFromEnv("../web/dist"), &DemoController{})
if err != nil {
	panic(err)
}

host.StoreWrite("docs-store", "user", "travis")   // write: synced to pages holding a store of the same name
fmt.Println(host.StoreRead("docs-store", "user")) // read: local cache
```

The Go host provides `StoreRead(id, key)` / `StoreWrite(id, key, value)`; writes push `setFromPeer` to windows holding that store.

</template>
</LangTabs>

## JS side

```js twoslash [app.js]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
import { AxonStore } from "axon-gui";

const store = new AxonStore("docs-store");   // the name must match the host side

store.set("user", "travis");                 // write: synchronised to the host
store.get("user");                          // read: local cache (same name and meaning on both sides, both are values)

// after the host writes, reading sees its value
const theme = store.get("theme");
```

<LiveDemo id="store" />

## Who notifies whom

| Action | What happens |
| --- | --- |
| `store.set("k", v)` | updates the local value, then sends `setFromPeer("k", v)` to the counterpart |
| counterpart write | applies `setFromPeer` locally and **does not echo back** (otherwise the two sides would ping-pong forever) |

So "both sides agree" comes from each side calling `set`, not from automatic two-way sync: whichever side
wrote last wins for that key.

## Hover to see return types

The type argument of `store.get<T>()` flows through to the return value — hover `count` to see it:

```ts twoslash
import { AxonStore } from "axon-gui";

const store = new AxonStore("docs-store", false);
const count = store.get<number>("counter");
```

## Key points

- **Names must match**: `AxonStore("docs-store", ...)` and `new AxonStore("docs-store")` are the same
  store; different names mean two independent stores.
- **Reads do not need `await`** (in JS `store.get("k")` is synchronous); use `store.prop("k")` when you need the property object (to write back).
- **Do not use it as a message queue**: it gives no ordering guarantees for notifications — use
  [events](/en/examples/event) for that.
- **Values must be JSON-serialisable**: `dict` / `list` / primitives.
