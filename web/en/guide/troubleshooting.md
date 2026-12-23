# Blank window, crashes and load failures

Typical symptoms: the window opens but stays blank, the page looks fine yet nothing ever "connects", or a call never returns.

Find out **which step** failed before digging in. Axon records three separate things:

| Field / event | What it records | How to read it |
| --- | --- | --- |
| `last_load` | Result of the most recent load: `{"ok": bool, "url": str}` | host-side API (see below) |
| `loadFailed` event | The load failed (404, unreachable, blocked) | `AxonEvent.addListener("loadFailed", fn)` |
| `last_crash` / `render_crashed` | Renderer exit record / whether the window is currently crashed | only on some hosts (see below) |
| `loadFinished` event | **Page loaded AND frontend channel ready** | `AxonEvent.addListener("loadFinished", fn)` |

`loadFinished` is the "everything is ready" confirmation, not the "page arrived" one — it does not fire when the page is up but the frontend channel has not connected yet. Use `last_load` to tell whether the page itself loaded.

<HostTabs>
<template #pyside6>

`last_load` / `last_crash` / `render_crashed` are window attributes:

```python
print(win.last_load)       # {"ok": False, "url": "..."} → address / network problem
print(win.last_crash)      # anything here → renderer problem
print(win.render_crashed)  # whether it is currently crashed
```

</template>
<template #pywebview>

Read the most recent load result with `host.last_load(name)`; there is no renderer-crash event:

```python
print(host.last_load("main"))
```

</template>
<template #tauri>

Read the most recent load result from the frontend with `invoke("axon_last_load")`; the host reports load failures through the `loadFailed` event, and there is no renderer-crash event:

```js
const info = await window.__TAURI__.core.invoke("axon_last_load");
```

</template>
<template #mygo>

Read the most recent load result with `host.LastLoad(label)`; the host reports load failures through the `loadFailed` event, and there is no renderer-crash event:

```go
info, ok := host.LastLoad("main")
```

</template>
</HostTabs>

## Three-step triage

1. **`last_load["ok"] is False`**: the page never loaded (wrong URL, dev server down, blocked by a security policy). Don't blame the channel — there is nothing for it to connect to.
2. **A crash record is populated** (when the host provides one): the renderer exited. `status` tells you crash vs. killed vs. normal shutdown (`normal: True` is not a fault); `webName` / `url` tell you which window and which page.
3. **Both fine but calls don't return**: the problem is the channel, not the load. Check that the frontend calls `AxonInit()`, that `onCall` is registered, and whether the call passes a `timeout` (a call without `timeout` waits forever once the channel is gone).

## Frontend and backend version mismatch

The frontend (`axon-gui` on npm) and the backend (`axon-gui` on PyPI) ship independently. When a page loads the npm bundle, it is easy to end up with "Python upgraded, page still on the old bundle".

Since 5.8.7 the handshake makes this observable: the frontend reads `AxonEnv.supports_protocol_version`.

| Value read | Meaning | Behaviour |
| --- | --- | --- |
| missing / `0` | backend < 5.8.7 | **large-string compression stays off**, one warning in the browser console |
| `>= 1` | backend knows the protocol | compression on, all four directions |

```js
// Seeing this in the page console means the versions disagree:
// [axon] backend has no protocol_version (probably < 5.8.7); large-string compression disabled
```

It only disables compression — calls still work. So the symptom is usually not an error but a **wrong shape for large values** (a string arriving as a `{"__axon_gz": ...}` bucket) or noticeably slower transfers. Check the console warning first, then compare both versions:

```bash
python -c "import importlib.metadata as m; print(m.version('axon-gui'))"  # Python side
npm ls axon-gui   # page side
```

## Reloading after a crash

<HostTabs>
<template #pyside6>

The default policy reloads after a crash, but stops once it keeps crashing, so a crash-reload loop cannot spin forever:

```python
win = AxonGUI("main", url, options={"crash_recovery": "reload", "crash_reload_limit": 3})
```

The counter only resets after the page has stayed up for 5 seconds. To handle it yourself, set `{"crash_recovery": "none"}` and listen for `renderProcessCrashed` (its payload carries `failedCalls`: how many in-flight calls were settled).

</template>
<template #pywebview>

This host has no renderer-crash event and no `crash_recovery` option; observe page load failures through the `loadFailed` event.

</template>
<template #tauri>

This host has no renderer-crash event and no `crash_recovery` option; observe page load failures through the `loadFailed` event.

</template>
<template #mygo>

This host has no renderer-crash event and no `crash_recovery` option; observe page load failures through the `loadFailed` event.

</template>
</HostTabs>
