# 架构与消息流

一页说清：一次调用从哪出发、经过什么、到哪结束。

## 全局只有一条通道

```text [消息流]
web page (Vue / HTML)                      host process
+-------------------------+                +-------------------------+
| await Axon.Xxx.method() |                | Xxx.method(...)         |
| Axon.Calc.value = 42    |--AxonJSCall--> | setVar / getVar         |
| AxonEvent.on("msg", fn) |                | 宿主调 JS               |
| AxonStore.get("k")      |<--AxonPYCall-- | AxonEvent               |
+-------------------------+                +-------------------------+
             \                                          /
              +---- host transport (由宿主实现) ----+
                      args are JSON
```

左边是网页（Vue、React 或者一个手写 HTML 页面），右边是宿主进程，都在同一个宿主窗口里。
两条路由方向相反：`AxonJSCall` 由网页发往宿主，`AxonPYCall` 由宿主发往网页；它们都跑在宿主通道上
（各宿主的通道实现见[宿主能力矩阵](/guide/hosts)）。参数与返回值走 JSON 序列化，四种宿主对外是同一套消息语义。

两条路由的分工：

| 通道 | 方向 | 用途 |
| --- | --- | --- |
| `AxonJSCallHandler` | JS → 宿主 | 调用方法、读写属性、事件、Store 写入 |
| `AxonPYCall` | 宿主 → JS | 反方向调用、宿主派发事件、Store 推送 |

两条都是**请求-响应**：每条消息带一个 `call_id`，另一端处理完按 id 回结果。所以两端都可以 `await`。

## 一次 JS → 宿主调用发生了什么

```js [app.js]
await Axon.DemoController.add(2, 3);
```

1. `Axon.DemoController.add(2, 3)` 生成一个 `call_id`，把回调挂在它名下。
2. 通过 `AxonJSCallHandler` 发出 `{call_id, web_name, controller_id: "DemoController", prop: "add", args: [2, 3]}`。
3. 宿主侧按 `web_name` 找到窗口，按 `controller_id` 找到控制器实例，取出 `add` 方法。
4. 宿主按该语言的执行模型调度方法，得到返回值（见下节）。
5. 用同一个 `call_id` 通过 `AxonPYCall` 回传结果。
6. JS 侧按 `call_id` 找到回调，Promise resolve —— `await` 拿到 `5`。

出异常也一样：宿主把异常信息回传，JS 侧的 Promise reject，`try/catch` 接住的就是宿主的错误消息。

## 线程模型

方法在后台执行，所以不会卡住界面，但也要注意别乱用共享状态。

<HostTabs>
<template #pyside6>

| 宿主方法的写法 | 跑在哪 |
| --- | --- |
| `def method(self)` | 工作线程池（默认 `CPU 核数 + 4` 个线程） |
| `async def method(self)` | 独立的 asyncio 事件循环 |
| `AxonMagicGUI.run(fn)` 里的 `fn` | Qt 主线程 |

需要碰 Qt 控件（弹窗、改窗口、动 QWidget）时用 `AxonMagicGUI`，见[魔法窗口](/examples/magicgui)。

</template>
<template #pywebview>

| 宿主方法的写法 | 跑在哪 |
| --- | --- |
| `def method(self)` | 工作线程池（默认 `CPU 核数 + 4` 个线程） |
| `async def method(self)` | 独立的 asyncio 事件循环 |

窗口操作通过宿主提供的窗口 API；没有 Qt 主线程。

</template>
<template #tauri>

Rust 宿主里每个请求在独立工作线程上执行，不占用宿主主线程。

</template>
<template #mygo>

Go 宿主里每个请求在独立的 goroutine 上执行，不占用宿主主线程；需要回 UI 主线程时用 `mygo.RunOnMain`。

</template>
</HostTabs>

## 属性、事件、Store 分别怎么走

| 用法 | 走的路 | 有返回值吗 |
| --- | --- | --- |
| `Axon.Xxx.method(...)` | JS → 宿主 调用 | 有，`await` 取 |
| `await Axon.Xxx.prop` | JS → 宿主 读属性 | 有 |
| `Axon.Xxx.prop = v` | JS → 宿主 写属性 | 不等返回 |
| 宿主侧派发事件 | 宿主 → JS 事件 | 没有 |
| `AxonEvent.dispatchPYEvent(...)` | JS → 宿主 事件 | 没有 |
| `store.set(...)` | 双向推送 | 没有 |
| 宿主侧调 JS | 宿主 → JS 调用 | 有，按语言页签里的写法取 |

## 启动顺序

页面刚加载时通道还没建好，所以：

1. 宿主侧创建窗口，先注册通道对象，再加载页面：

<HostTabs>
<template #pyside6>

```python
win = AxonGUI("main", url)
```

</template>
<template #pywebview>

```python
host.open_window("main", url)
```

</template>
<template #tauri>

```rust
tauri::Builder::default()
    .setup(|app| { /* 创建主窗口并加载页面 */ Ok(()) })
```

</template>
<template #mygo>

```go
host.OpenWindow("main", mygo.WindowOptions{URL: axonmygo.DefaultPage(), Width: 900, Height: 600})
```

</template>
</HostTabs>

2. 页面里 `await AxonInit()`，宿主通道连上，拿到 `{connected: true}`。
3. JS 侧告诉宿主「我好了」，宿主这才派发 `loadFinished` 事件。
4. 之后两端可以随意互调。

这也解释了为什么 `loadFinished` 事件不会漏：它等 JS 报到之后才发。没连上宿主时 `AxonInit()` 返回 `{connected: false, reason: "no-qt-transport"}`，页面可以据此退化成普通网页（见[双模式](/projects/dual-mode)）。

## 多窗口

- 宿主创建窗口时指定窗口名，名字在进程内唯一（各宿主开窗 API 见[跨窗口交互](/examples/multi-window)）。
- 控制器注册在某个窗口名下，只在该窗口可用；不写窗口名则对所有窗口可用。
- `AxonStore` 和 `AxonEvent` 是进程级的，天然跨窗口；要给所有窗口发消息，宿主侧广播或 JS 侧 `AxonCross.broadcast`，见[广播](/examples/broadcast)。
