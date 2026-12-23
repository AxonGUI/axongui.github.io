# 窗口白屏、崩溃与加载失败怎么查

典型症状：窗口起来了但一片白、或者页面看着正常却一直「连不上」、或者调用永远不返回。

先分清是**哪一步**出的问题，再动手查。Axon 把三件事分开记了：

| 字段 / 事件 | 记的是什么 | 怎么看 |
| --- | --- | --- |
| `last_load` | 最近一次加载的结果：`{"ok": bool, "url": str}` | 宿主侧 API（见下） |
| `loadFailed` 事件 | 加载失败（404、连不上、被拦截） | `AxonEvent.addListener("loadFailed", fn)` |
| `last_crash` / `render_crashed` | 渲染进程退出记录 / 当前是否处在崩溃状态 | 仅部分宿主提供（见下） |
| `loadFinished` 事件 | **页面加载完成 + 前端通道就绪**，两件都齐了 | `AxonEvent.addListener("loadFinished", fn)` |

注意 `loadFinished` 事件是「都好了」的确认，不是「页面到了」的确认——页面到了但前端通道还没连上时它不会派发。判断「页面本身有没有加载成功」请看 `last_load`。

<HostTabs>
<template #pyside6>

`last_load` / `last_crash` / `render_crashed` 是窗口属性：

```python
print(win.last_load)       # {"ok": False, "url": "..."} → 问题在网络/地址
print(win.last_crash)      # 有内容 → 问题在渲染进程
print(win.render_crashed)  # 当前是否崩溃
```

</template>
<template #pywebview>

用 `host.last_load(name)` 读最近一次加载结果；没有渲染进程崩溃事件：

```python
print(host.last_load("main"))
```

</template>
<template #tauri>

前端用 `invoke("axon_last_load")` 读最近一次加载结果；宿主通过 `loadFailed` 事件通知加载失败，没有渲染进程崩溃事件：

```js
const info = await window.__TAURI__.core.invoke("axon_last_load");
```

</template>
<template #mygo>

用 `host.LastLoad(label)` 读最近一次加载结果；宿主通过 `loadFailed` 事件通知加载失败，没有渲染进程崩溃事件：

```go
info, ok := host.LastLoad("main")
```

</template>
</HostTabs>

## 三步定位

1. **`last_load["ok"] is False`**：页面根本没加载成功（地址写错、后端没起、被跨域/安全策略拦）。此时不要怀疑通道——通道没东西可连。
2. **崩溃记录有内容**（宿主提供时）：渲染进程退出了。`status` 说明是崩溃、被系统杀还是正常关闭（`normal: True` 时不算故障）；`webName` / `url` 告诉你崩的是哪个窗口、哪个页面。
3. **两者都正常但调用不返回**：问题在通道，不在加载。检查前端有没有 `AxonInit()`、有没有注册 `onCall`，以及调用是否写了 `timeout`（没写 timeout 的调用在通道断开时会一直等）。

## 前后端版本不一致

前端（`axon-gui` npm 包）和后端（`axon-gui` Python 包）是两个独立发布的东西。页面里跑的是 npm 包时，很容易出现「后端已经升到新版、页面里还是旧包」。

Axon 从 5.8.7 起把这件事变成可观测：握手时前端读 `AxonEnv.supports_protocol_version`。

| 读到 | 含义 | 行为 |
| --- | --- | --- |
| 缺失 / `0` | 后端 < 5.8.7 | **不启用大字符串压缩**，并在浏览器控制台 warn 一次 |
| `>= 1` | 后端认识当前协议 | 照常压缩（四个方向都压） |

```js
// 页面控制台里看到这行，就是版本不一致：
// [axon] 后端没有 protocol_version（大概率 < 5.8.7），本次不启用大字符串压缩
```

它只是“关掉压缩”，不会让调用失败——所以症状往往不是报错，而是**大对象传过去形状不对**（比如本该是字符串，收到的却是 `{"__axon_gz": ...}` 桶），或者大 payload 传输明显变慢。先看控制台 warn，再核对两边版本：

```bash
python -c "import importlib.metadata as m; print(m.version('axon-gui'))"  # Python 侧
npm ls axon-gui   # 页面侧
```

## 崩溃后的重载

<HostTabs>
<template #pyside6>

默认策略是崩了自动重载，但连续崩到阈值就停手，避免「崩-重载-崩」死循环：

```python
win = AxonGUI("main", url, options={"crash_recovery": "reload", "crash_reload_limit": 3})
```

页面稳定 5 秒后计数才会清零。想自己接管就设 `{"crash_recovery": "none"}` 并监听 `renderProcessCrashed` 事件（载荷含 `failedCalls`：崩掉时有几个在飞调用被了结了）。

</template>
<template #pywebview>

本宿主没有渲染进程崩溃事件，也没有 `crash_recovery` 配置；页面加载失败通过 `loadFailed` 事件观察。

</template>
<template #tauri>

本宿主没有渲染进程崩溃事件，也没有 `crash_recovery` 配置；页面加载失败通过 `loadFailed` 事件观察。

</template>
<template #mygo>

本宿主没有渲染进程崩溃事件，也没有 `crash_recovery` 配置；页面加载失败通过 `loadFailed` 事件观察。

</template>
</HostTabs>
