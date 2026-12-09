# 多语言控制器（进程外）

控制器不必写在 Python 进程里。用 Node、Go、C#、Rust 写一个普通子进程，注册之后
前端调用方式**一个字都不用改**：

```js
await Axon.Echo.add(1, 2);        // 与进程内 Python 控制器完全同语义
Axon.Echo.total = 9;              // 写属性
await Axon.Echo.total;            // 读属性
```

## 支持的 SDK

| 语言 | 入口 | 写法 |
| --- | --- | --- |
| Node | `serve(controller)` / `serve(a, b)` | [Node 控制器](/guide/controllers/node) |
| Go | `axon.Serve(&Controller{})` / `Serve(&A{}, &B{})` | [Go 控制器](/guide/controllers/go) |

C#/.NET 与 Rust 的 SDK 在规划中；协议本身与语言无关，先接上的语言跑同一套一致性断言
（`npx axon-conformance`，来自 `axon-controller` 包）验收，15 条与 Node 完全相同。

## 部署前提

控制器是**子进程**，命令在你运行 Python 宿主的那台机器上执行，所以至少有一样东西得在场上：

| 语言 | 用户机器需要 | 建议 |
| --- | --- | --- |
| Python（进程内） | 无（宿主自带） | — |
| Node | `node` 运行时，或 SEA 单文件 | 要求 Node LTS；或按 [Node 页](/guide/controllers/node) 打 SEA，用户端零依赖 |
| Go | `go` 工具链（`go run`）或一个编译好的二进制 | 生产用 `go build` 出二进制，用户端零依赖，启动也更快 |
| C# / Rust（规划中） | .NET 运行时 / 无（Rust 编成二进制） | 同 Go：优先自包含发布 |

命令找不到时，第一次调用会直接抛 `FileNotFoundError`（信息里带命令名，例如 `'node'`），
不会静默失败；`RemoteController` 的启动超时、第一行不是 `hello`、协议版本不匹配也都会报错并附双方版本。

## 三步接入

### 1. 写控制器

在 [Node](/guide/controllers/node) 或 [Go](/guide/controllers/go) 页里照抄一份。共同点只有两条：
进程在 stdio 上起服务，第一行必须是 `hello`。

### 2. 注册

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "node", ["echo.mjs"]),
    id="Echo",
)
```

Go 控制器换 `kind` 与命令即可：

```python
AxonController.register(
    RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]),
    id="Echo",
)
```

编译成二进制的控制器不用工具链，直接把路径当命令传：`RemoteController("Echo", "./echo", [])`。

注册本身不启动进程：第一次调用时才拉起，之后复用；进程意外退出后再调用会重新拉起。

### 3. 调用

前端与进程内控制器没有任何区别（上面的三行就是全部）。

## 语义对照

| 前端写法 | 落到子进程 |
| --- | --- |
| `Axon.Echo.add(1, 2)` | `add(1, 2)` |
| `Axon.Echo.add([1, 2])` / 需要 kwargs 时 | `add(args, kwargs)` 打包写法 |
| `await Axon.Echo.total` | 读属性 `total` |
| `Axon.Echo.total = 9` | 写属性 `total` |
| 控制器抛异常 | `AxonRemoteError`，`message` 一行、`detail` 是远端 traceback |
| 超过 `timeout`（默认 10s） | `AxonTimeoutError`，进程保留 |
| 子进程退出 | 在途请求失败，下一次调用重新拉起 |

读属性走的是异步通道，**不会**在 Qt 主线程上等一次子进程往返。

## 协议要点

线格式唯一来源是仓库里的 `spec/controller-v1.md`：stdio 上的一行一个 JSON，
启动先发 `hello`（带协议版本、方法/属性自述），之后是 `call` / `get` / `set` 请求与
`ok` / `error` 响应。

两条容易踩的：

- **stdout 只走协议**，日志一律写 stderr —— 往 stdout 打一行日志会被当成坏帧。
- 协议版本与包版本相互独立；宿主只接受主版本相同的控制器，不匹配时启动即报错并带上双方版本。

## 限制（v1）

- 只支持「Python 宿主 + 外部控制器」。让别的语言开窗口（替代 PySide6）不在这一版范围内。
- 每次属性读写都是一次往返；高频小属性建议改成方法一次取回。
- 事件（`AxonEvent`）目前只支持 Python 侧发布，外部控制器订阅能力在后续版本补。

## 排错

- 启动超时：先手动跑一遍命令，确认第一行是 `hello` 而不是别的输出。
- 版本不匹配：错误信息里有双方版本，升 SDK 或宿主其一。
- 想确认线格式：`npx axon-conformance node echo.mjs`（Go 用 `go -C sdk/go run ./echo`，并设 `AXON_CONFORMANCE_PROFILE=go`），
  这套断言不依赖 Qt，任何语言的 SDK 跑绿即视为接上。
