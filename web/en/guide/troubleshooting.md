# Blank window, crashes and load failures

Typical symptoms: the window opens but stays blank, the page looks fine yet nothing ever "connects", or a call never returns.

Find out **which step** failed before digging in. Axon records three separate things:

| Field / event | What it records | How to read it |
| --- | --- | --- |
| `last_load` | Result of the most recent load: `{"ok": bool, "url": str}` | `win.last_load` |
| `loadFailed` event | The load failed (404, unreachable, blocked) | `AxonEvent.addListener("loadFailed", fn)` |
| `last_crash` | Renderer exit: `status` / `exitCode` / `normal` / `webName` / `url` | `win.last_crash` |
| `render_crashed` | Whether the window is currently in a crashed state | `win.render_crashed` |
| `loadFinished` event | **Page loaded AND frontend channel ready** | `AxonEvent.addListener("loadFinished", fn)` |

`loadFinished` is the "everything is ready" confirmation, not the "page arrived" one — it does not fire when the page is up but the frontend channel has not connected yet. Use `last_load` to tell whether the page itself loaded.

## Three-step triage

```python
from axon import AxonEvent, AxonGUI

win = AxonGUI("main", "http://127.0.0.1:5173/")

def on_load_failed(info: dict) -> None:
    # {"webName": "main", "url": "..."}
    print("page failed to load:", info["webName"], info["url"])

AxonEvent.add_listener("loadFailed", on_load_failed)

# and you can look back at any time
print("last load:", win.last_load)      # {"ok": False, "url": "..."} → address / network problem
print("ever crashed:", win.last_crash)  # anything here → renderer problem
```

1. **`last_load["ok"] is False`**: the page never loaded (wrong URL, dev server down, blocked by a security policy). Don't blame the channel — there is nothing for it to connect to.
2. **`last_crash` is populated**: the renderer exited. `status` tells you crash vs. killed vs. normal shutdown (`normal: True` is not a fault); `webName` / `url` tell you which window and which page.
3. **Both fine but calls don't return**: the problem is the channel, not the load. Check that the frontend calls `AxonInit()`, that `onCall` is registered, and whether the call passes a `timeout` (a call without `timeout` waits forever once the channel is gone).

## Reloading after a crash

The default policy reloads after a crash, but stops once it keeps crashing, so a crash-reload loop cannot spin forever:

```python
win = AxonGUI("main", url, options={"crash_recovery": "reload", "crash_reload_limit": 3})
```

The counter only resets after the page has stayed up for 5 seconds. To handle it yourself, set `{"crash_recovery": "none"}` and listen for `renderProcessCrashed` (its payload carries `failedCalls`: how many in-flight calls were settled).
