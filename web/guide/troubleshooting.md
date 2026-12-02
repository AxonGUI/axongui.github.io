# 窗口白屏、崩溃与加载失败怎么查

典型症状：窗口起来了但一片白、或者页面看着正常却一直「连不上」、或者调用永远不返回。

先分清是**哪一步**出的问题，再动手查。Axon 把三件事分开记了：

| 字段 / 事件 | 记的是什么 | 怎么看 |
| --- | --- | --- |
| `last_load` | 最近一次加载的结果：`{"ok": bool, "url": str}` | `win.last_load` |
| `loadFailed` 事件 | 加载失败（404、连不上、被拦截） | `AxonEvent.addListener("loadFailed", fn)` |
| `last_crash` | 渲染进程退出：`status` / `exitCode` / `normal` / `webName` / `url` | `win.last_crash` |
| `render_crashed` | 当前是否处在崩溃状态 | `win.render_crashed` |
| `loadFinished` 事件 | **页面加载完成 + 前端通道就绪**，两件都齐了 | `AxonEvent.addListener("loadFinished", fn)` |

注意 `loadFinished` 事件是「都好了」的确认，不是「页面到了」的确认——页面到了但前端通道还没连上时它不会派发。判断「页面本身有没有加载成功」请看 `last_load`。

## 三步定位

```python
from axon import AxonEvent, AxonGUI

win = AxonGUI("main", "http://127.0.0.1:5173/")

def on_load_failed(info: dict) -> None:
    # {"webName": "main", "url": "..."}
    print("页面没加载成功:", info["webName"], info["url"])

AxonEvent.add_listener("loadFailed", on_load_failed)

# 之后任何时候都可以回头查
print("最近一次加载:", win.last_load)      # {"ok": False, "url": "..."} → 问题在网络/地址
print("是否崩溃过:", win.last_crash)        # 有内容 → 问题在渲染进程
```

1. **`last_load["ok"] is False`**：页面根本没加载成功（地址写错、后端没起、被跨域/安全策略拦）。此时不要怀疑通道——通道没东西可连。
2. **`last_crash` 有内容**：渲染进程退出了。`status` 说明是崩溃、被系统杀还是正常关闭（`normal: True` 时不算故障）；`webName` / `url` 告诉你崩的是哪个窗口、哪个页面。
3. **两者都正常但调用不返回**：问题在通道，不在加载。检查前端有没有 `AxonInit()`、有没有注册 `onCall`，以及调用是否写了 `timeout`（没写 timeout 的调用在通道断开时会一直等）。

## 崩溃后的重载

默认策略是崩了自动重载，但连续崩到阈值就停手，避免「崩-重载-崩」死循环：

```python
win = AxonGUI("main", url, options={"crash_recovery": "reload", "crash_reload_limit": 3})
```

页面稳定 5 秒后计数才会清零。想自己接管就设 `{"crash_recovery": "none"}` 并监听 `renderProcessCrashed` 事件（载荷含 `failedCalls`：崩掉时有几个在飞调用被了结了）。
