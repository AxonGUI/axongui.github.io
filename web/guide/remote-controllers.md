# 多语言控制器（进程外）

控制器不必写在 Python 进程里。用 Node、Go、C#、Rust 写一个普通子进程，注册之后
前端调用方式**一个字都不用改**：

```js
await Axon.Echo.add(1, 2);        // 与进程内 Python 控制器完全同语义
Axon.Echo.total = 9;              // 写属性
await Axon.Echo.total;            // 读属性
```

## 三步接入

### 1. 写控制器

#### Node

```js
// echo.mjs
import { serve } from "axon-gui/controller";

class Echo {
  constructor() { this.total = 0; }
  add(a, b) { return a + b; }
  get_total() { return this.total; }
}

serve(new Echo(), { name: "Echo" });
```

#### Go

```go
package main

import axon "github.com/AxonGUI/Axon/sdk/go"

type Echo struct{ Total float64 `axon:"total"` }

func (e *Echo) Add(a, b float64) float64 { return a + b }
func (e *Echo) Get_total() float64       { return e.Total }

func main() { axon.Serve(&Echo{}) }
```

导出的方法/字段自动登记，名字首字母转小写（`Add` → `add`，`Total` → `total`）；
字段可用 `axon:"名字"` 改登记名；返回 `error` 的方法在前端变成异常。

Go 的 `axon.Serve()` 与 Node 的 `serve()` 同名同义：把控制器挂到 stdio 上；`axon.Run` 是 v0.1.0 的旧名字，保留为 Deprecated 别名。

`serve()` 把实例上的方法自动登记为可调用属性、其余字段登记为可读写属性；
`async` 方法、`this` 绑定、抛出的异常都会按协议回给前端。


### 2. 注册

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "node", ["echo.mjs"]),
    id="Echo",
)
```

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
- 想确认线格式：`node node_modules/axon-gui/sdk/node/conformance.mjs node echo.mjs`（Go 用 `go -C sdk/go run ./echo`，并设 `AXON_CONFORMANCE_PROFILE=go`），
  这套断言不依赖 Qt，任何语言的 SDK 跑绿即视为接上。
