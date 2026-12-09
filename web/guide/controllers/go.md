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
- 返回 `error` 的方法在前端变成异常；自定义错误类型名实现 `AxonType() string`。

`axon.Serve()` 与 Node 的 `serve()` 同名同义：把控制器挂到 stdio 上。
`axon.Run` 是 v0.1.0 的旧名字，保留为 Deprecated 别名。

一个进程挂多个控制器（协议 v2，需要 `axon-gui >= 5.8.11`）：

```go
func main() { axon.Serve(&Echo{}, &Math{}) }
```

多控制器时名字取类型名（`Echo`、`Math`），不能再用 `Options.Name` 改名；
同进程的控制器共享生死。

## 注册与调用

开发时用 `go run` 最省事：

```python
AxonController.register(
    RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]),
    id="Echo",
)
```

生产环境先编译，注册时直接指二进制——用户机器上不需要 Go 工具链，启动也快：

```bash
go build -o echo ./echo
```

```python
AxonController.register(
    RemoteController("Echo", "./echo", []),
    id="Echo",
)
```

`RemoteController` 的第二个参数就是**可执行文件本身**；`"node"` / `"go"` 只是在开发期
借用的解释器和工具链。相对路径按宿主进程的工作目录解析，建议写绝对路径，或者传 `cwd=`。

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## 一致性套件

```bash
# 开发期（借工具链）
AXON_CONFORMANCE_PROFILE=go npx axon-conformance go -C sdk/go run ./echo

# 编译后的二进制（零参数，5.8.10 起支持）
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

- 启动超时：`go -C sdk/go run ./echo` 手动跑，确认第一行是 `hello`。
- 日志写 `os.Stderr`；`fmt.Println` 会打断协议帧。
