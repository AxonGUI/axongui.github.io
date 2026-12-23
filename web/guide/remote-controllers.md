# 多语言控制器（进程外）

控制器不必写在 Python 进程里。用 Node、Go、C# 或 Rust 写一个普通子进程，
注册之后前端调用方式**一个字都不用改**：

```js
await Axon.Echo.add(1, 2);        // 与进程内 Python 控制器完全同语义
Axon.Echo.total = 9;              // 写属性
await Axon.Echo.total;            // 读属性
```

## 什么时候用

| 情况 | 建议 |
| --- | --- |
| 逻辑简单、启动快、要和宿主共享 Python 状态 | 写成进程内 Python 控制器，少一层进程 |
| 已经有现成的 Node / Go 服务，想直接暴露给页面 | 进程外控制器，包一层 `serve()` / `axon.Serve()` 即可 |
| 计算重、容易把宿主主线程拖卡 | 进程外：请求走异步通道，宿主主线程不等往返 |
| 希望控制器崩溃不带走宿主 | 进程外：崩溃只影响在途请求，下一次调用自动重拉 |

进程外不是「更高级」的写法：多一层进程就多一层部署与调试成本，没有上面的理由就用进程内。

## 支持的 SDK

| 语言 | 入口 | 写法 |
| --- | --- | --- |
| Node | `serve(controller)` / `serve(a, b)` | [Node 控制器](/guide/controllers/node) |
| Go | `axon.Serve(&Controller{})` / `Serve(&A{}, &B{})` | [Go 控制器](/guide/controllers/go) |
| C#/.NET | `Serve(a, b)` | [C# 控制器](/guide/controllers/csharp) |
| Rust | `axon::serve(vec![Box::new(Controller)])` | [Rust 控制器](/guide/controllers/rust) |

Node、Go、C#/.NET 与 Rust 的 SDK 都已提供。协议本身与语言无关，新接一种语言先跑一致性套件
（`npx axon-conformance`，来自 `axon-controller` 包）：单控制器 15 条，带多控制器时 19 条。

## 三步接入

### 1. 写控制器

照 [Node](/guide/controllers/node) 或 [Go](/guide/controllers/go) 页抄一份。共同点只有两条：
进程在 stdio 上起服务，第一行必须是 `hello`。

### 2. 注册

```python
from axon import AxonController, RemoteController

# 第一个参数是前端侧的名字，要与控制器自报的名字一致（默认取类名 "Echo"）
AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]))
```

Go 控制器换命令即可：

```python
AxonController.register(RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]))
```

编译成二进制的控制器不用工具链，直接把路径当命令传：`RemoteController("Echo", "./echo", [])`。

**一个进程挂多个控制器**时用 `RemoteControllers`，名字由 hello 里的映射逐个给出：

```python
from axon import AxonController, RemoteControllers

AxonController.register(RemoteControllers("./multi", []))
```

两种注册都接受这些参数：

| 参数 | 默认 | 用途 |
| --- | --- | --- |
| `cwd` | 宿主进程的工作目录 | 相对命令/脚本按它解析；建议显式给 |
| `env` | 宿主环境变量 | 追加/覆盖子进程环境，例如 `PATH`、代理 |
| `timeout` | `10` 秒 | 启动握手与单次请求的超时 |
| `auto_restart` | `True` | 进程崩溃后，下一次调用是否自动重拉 |

### 3. 调用

前端与进程内控制器没有任何区别（开头那三行就是全部）。

## 生命周期与状态

- **单控制器**注册时不启动进程，第一次调用才拉起，之后复用；**多控制器**在注册阶段
  就握手一次（要拿到名字才能登记），之后同样是常驻进程。
- 控制器对象在子进程里常驻，**跨调用保留状态**（例如一个累加计数器）；进程重启后状态归零。
- 同一进程里的多个控制器**共享生死**：进程退出，它们一起掉线。
- 进程崩溃时在途请求失败，下一次调用自动重拉；`auto_restart=False` 则改为直接报错。
- 单个请求超时只失败该请求，进程保留。

## 语义对照

| 前端写法 | 落到子进程 |
| --- | --- |
| `Axon.Echo.add(1, 2)` | `add(1, 2)` |
| `Axon.Echo.add([1, 2])` / 需要 kwargs 时 | `add(args, kwargs)` 打包写法 |
| `await Axon.Echo.total` | 读属性 `total` |
| `Axon.Echo.total = 9` | 写属性 `total` |
| 控制器抛异常 | `AxonRemoteError`，`message` 一行、`detail` 是远端 traceback |
| 超过 `timeout` | `AxonTimeoutError`，进程保留 |
| 子进程退出 | 在途请求失败，下一次调用重新拉起 |

两点容易误解：

- 读属性走的是异步通道，**不会**在宿主主线程上等一次子进程往返。
- 同一控制器的多个请求可以**并发**执行（四种 SDK 都是每读到一行就起一个处理），
  控制器里的共享状态要自己同步；需要严格串行就在控制器里加锁或排队。

## 各语言 SDK

| 语言 | 单进程多控制器 | `kwargs` | 一致性套件 |
| --- | --- | --- | --- |
| [Node](/guide/controllers/node) | ✓（`serve([a, b])`） | ✓ | 22 / 22 · 27 / 27 |
| [Go](/guide/controllers/go) | ✓（`Serve(&A{}, &B{})`） | ✗ 显式拒绝（`kwargs_unsupported`） | 同上 |
| [C#](/guide/controllers/csharp) | ✓（`Serve(a, b)`） | ✓ | 同上 |
| [Rust](/guide/controllers/rust) | ✓（`serve(vec![…])`） | ✓ | 同上 |

一致性套件（`sdk/node/conformance.mjs`）检查的是协议形状：hello、方法/属性、错误类型、`set` 返回
`null`、1 MiB 大负载、多控制器路由与未知控制器。新接一种语言先让它在这套套件上全绿，再接进产品。

## 部署前提

控制器是**子进程**，命令在你运行 Python 宿主的那台机器上执行，所以至少有一样东西得在场上：

| 语言 | 用户机器需要 | 建议 |
| --- | --- | --- |
| Python（进程内） | 无（宿主自带） | — |
| Node | `node` 运行时，或 SEA 单文件 | 要求 Node LTS；或按 [Node 页](/guide/controllers/node) 打 SEA，用户端零依赖 |
| Go | `go` 工具链（`go run`）或一个编译好的二进制 | 生产用 `go build` 出二进制，用户端零依赖，启动也更快 |
| C# | .NET 运行时（或自包含发布） | `dotnet publish` 出单目录，用户端零依赖 |
| Rust | 无（编译成二进制） | 直接分发二进制 |

命令找不到时，第一次调用会直接抛 `FileNotFoundError`（信息里带命令名，例如 `'node'`），
不会静默失败；启动超时、第一行不是 `hello`、协议不兼容也都会报错并附双方版本。

### 随桌面客户端分发

控制器二进制要自己打进安装包，放在客户端能找到的位置（常见做法：与可执行文件同目录）。
注册时按 `sys.executable` 所在目录拼绝对路径，不要用相对路径——客户端的工作目录不可靠：

```python
import os, sys
from axon import AxonController, RemoteController

base = os.path.dirname(sys.executable)   # PyInstaller 打包后指向 exe 所在目录
AxonController.register(RemoteController("Echo", os.path.join(base, "echo"), []))
```

## 协议要点

线格式唯一来源是仓库里的 [`spec/controller.md`](https://github.com/AxonGUI/Axon/blob/main/spec/controller.md)：
stdio 上的一行一个 JSON，启动先发 `hello`（带协议版本、方法/属性自述），之后是
`call` / `get` / `set` 请求与 `ok` / `error` 响应。

- **stdout 只走协议**，日志一律写 stderr —— 往 stdout 打一行日志会被当成坏帧；
  子进程的 stderr 原样进宿主的 stderr，排错时直接看终端/日志。
- 协议版本与包版本相互独立，宿主校验主版本；不匹配时启动即报错并带上双方版本。

## 当前限制

- 挂载入口按宿主不同：

<HostTabs>
<template #pyside6>

在 Python 宿主里显式注册：`AxonController.register(RemoteController(…))`（见[宿主侧 API](/api/python)）。

</template>
<template #pywebview>

在 Python 宿主里显式注册：`AxonController.register(RemoteController(…))`（见[宿主侧 API](/api/python)）。

</template>
<template #tauri>

用环境变量 `AXON_REMOTE="命令 参数…"` 挂一个进程外控制器（见[宿主侧 API](/api/python)）。

</template>
<template #mygo>

用环境变量 `AXON_REMOTE="命令 参数…"`，或在应用里调 `host.Kernel().SpawnRemote(命令, 参数, env)`。

</template>
</HostTabs>

- 每次属性读写都是一次往返；高频小属性建议改成方法一次取回。
- 事件（`AxonEvent`）的发布方目前仍是宿主（各宿主派发方式见[事件](/examples/event)），外部控制器还不能订阅；后续版本补。

## 排错

- 启动超时：先手动跑一遍命令，确认第一行是 `hello` 而不是别的输出；`go run` 首次编译慢，
  可以调大 `timeout` 或改用编译好的二进制。
- 名字对不上：`hello` 里的名字就是前端 `Axon.<名字>`，宿主侧注册的第一个参数要与它一致。
- 版本不匹配：错误信息里有双方版本，升 SDK 或宿主其一。
- 想确认线格式：`npx axon-conformance node echo.mjs`（Go 用 `go -C sdk/go run ./echo`，并设
  `AXON_CONFORMANCE_PROFILE=go`），这套断言不依赖 Qt，任何语言的 SDK 跑绿即视为接上。
