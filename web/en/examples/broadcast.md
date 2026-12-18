# Broadcast: one call, every window

<span class="channel-tag">host → all windows</span>

A process can open several windows. On a Python host, `Axon.broadcast` sends one call to the method of
the same name on the object of the same name in **every window that is still alive**, returning one
`Future` per window in a list. On Tauri, the same thing is the JS-side `AxonCross.broadcast()` (see
[cross-window interaction](/en/examples/multi-window)).

It has nothing to do with running on the UI thread: that is about *which thread* runs the code, the
broadcast is about *who receives it*.

## Host side

<LangTabs>
<template #python>

```python [controller.py]
from axon import Axon

# DocsJS.note(...) is called in every window; one Future per window
futures = Axon.broadcast.DocsJS.note("hi from python")

for future in futures:          # collect the results if you care, otherwise skip
    future.result(5)
```

The Python tab applies to both PySide6 and pywebview (both keep their windows in the same registry).

</template>
<template #rust>

The Tauri host has no Rust-side broadcast API: the Rust SDK has no `AxonCross` / broadcast counterpart.
To hit every window, use JS `AxonCross.broadcast({ controller, func, args })`; to notify one window from a
Rust controller, call `axon_controller::js::call("window-label JS controller", …)` (see
[Calling JS from the host](/en/examples/py-to-js)).

</template>
</LangTabs>

## JS side

Nothing special is needed on the JS side — any window that registered a controller with that name (here
`DocsJS`) receives the call:

```js twoslash [docs-js.js]
// @noErrors
import { Axon, AxonCall, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
import { AxonController } from "axon-gui";

AxonController.register("DocsJS", {
  note(text) {
    console.log("[broadcast]", text);   // printed once per window
    return text;
  },
});
```

<LiveDemo id="broadcast" />

## Key points

- **No ordering guarantee** and no de-duplication: every window gets the call once.
- **Failures are independent**: an exception in one window only affects that window's `Future`; inspect it
  with `future.exception()`.
- **Closed windows are gone**: the broadcast only reaches live windows; nothing is queued or replayed.
- **Use it for "everyone should know"** notifications (theme change, global state). To reach one specific
  window, call `Axon("that-window").DocsJS.note(...)`.

::: tip Related
To run something on the Qt main thread, use the [magic window](/en/examples/magicgui).
:::
