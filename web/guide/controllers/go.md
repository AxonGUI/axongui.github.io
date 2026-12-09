# Go 控制器

模块：`github.com/AxonGUI/Axon/sdk/go`。

## 写

```go
package main

import axon "github.com/AxonGUI/Axon/sdk/go"

type Echo struct{ Total float64 `axon:"total"` }

func (e *Echo) Add(a, b float64) float64 { return a + b }
func (e *Echo) Get_total() float64       { return e.Total }

func main() { axon.Serve(&Echo{}) }
```

- 导出的方法/字段自动登记，名字首字母转小写（`Add` → `add`，`Total` → `total`）。
- 字段可用 `axon:"名字"` 改登记名。
- 返回 `error` 的方法在前端变成异常；自定义错误类型实现 `AxonType() string` 可指定类型名。
- 控制器实例必须传指针（`&Echo{}`）：传值会编译不了或改不到原对象，`Serve` 直接报错。
- 控制器实例常驻：跨调用保留状态（字段一直有效），进程重启才归零。
- 只支持位置参数；带 `kwargs` 的调用会明确报「不支持关键字参数」，不会静默传空。
- 整数参数收到小数会报错，不静默截断；字段与同名方法冲突时 `Serve` 直接报错（用 `axon:"-"` 隐藏字段）。
- 每读到一条请求就起一个 goroutine，多个调用可以并发执行；共享状态要自己加锁。
- `axon.Run` 是旧入口名，仍保留为别名；新代码用 `axon.Serve`。

一个进程挂多个控制器：

```go
func main() { axon.Serve(&Echo{}, &Math{}) }
```

名字取类型名（`Echo`、`Math`），不能再用 `Options.Name` 改名；同进程的控制器共享生死。

## 注册与调用

开发时用 `go run` 最省事：

```python
from axon import AxonController, RemoteController

# 名字与控制器自报的名字一致（类型名 "Echo"）
AxonController.register(RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]))
```

生产环境先编译，注册时直接指二进制——用户机器上不需要 Go 工具链，启动也快：

```bash
go build -o echo ./echo
```

```python
AxonController.register(RemoteController("Echo", "./echo", []))
```

多控制器（一个进程里 `axon.Serve(&Echo{}, &Math{})`）用 `RemoteControllers`，名字由 hello 里的映射
逐个给出。开发期直接借 `go run`，与编译后的二进制完全等价：

```python
from axon import AxonController, RemoteControllers

# 开发期：go run 首次要编译，timeout 留点余量
AxonController.register(
    RemoteControllers("go", ["-C", "/repo/sdk/go", "run", "./multi"], timeout=60)
)

# 生产：编译好的二进制
AxonController.register(RemoteControllers("./multi", []))
```

同一进程里的控制器共享生死；前端调用与单控制器完全一样：`await Axon.Math.mul(3, 4)`。

`RemoteController` 的第二个参数就是**可执行文件本身**；`"go"` 只是在开发期借用的工具链。
相对路径按宿主进程的工作目录解析，建议写绝对路径，或者传 `cwd=`：

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## 一致性套件

```bash
# 开发期（借工具链）
AXON_CONFORMANCE_PROFILE=go npx axon-conformance go -C sdk/go run ./echo

# 编译后的二进制（零参数）
go build -o ./echo ./echo
AXON_CONFORMANCE_PROFILE=go npx axon-conformance ./echo

# 多控制器
AXON_CONFORMANCE_MULTI="go -C sdk/go run ./multi" \
  AXON_CONFORMANCE_PROFILE=go npx axon-conformance go -C sdk/go run ./echo
```

`npx axon-conformance` 来自 `axon-controller` 包（`npm i -D axon-controller`）；
`AXON_CONFORMANCE_PROFILE=go` 只放宽 traceback 一条（Go 的 panic 栈不带 JS 的函数名），
其余 14 条与 Node 完全相同。

## 排错

- 启动超时：`go -C sdk/go run ./echo` 手动跑，确认第一行是 `hello`；首次编译慢，可以调大
  `timeout` 或改用编译好的二进制。
- 日志写 `os.Stderr`；`fmt.Println` 会打断协议帧。
- 名字对不上：前端是 `Axon.<类型名>`，Python 侧注册的第一个参数要与它一致。
