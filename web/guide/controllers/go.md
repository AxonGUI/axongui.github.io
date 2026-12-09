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

生产部署别用 `go run`：`go build -o echo ./echo` 出一个二进制，注册时直接指它
（`RemoteController("Echo", "./echo", [])`），用户端就不需要 Go 工具链，启动也快。

## 注册与调用

```python
AxonController.register(
    RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]),
    id="Echo",
)
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## 一致性套件

```bash
AXON_CONFORMANCE_PROFILE=go node node_modules/axon-gui/sdk/node/conformance.mjs go -C sdk/go run ./echo
```

`AXON_CONFORMANCE_PROFILE=go` 只放宽 traceback 一条（Go 的 panic 栈不带 JS 的函数名），
其余 13 条与 Node 完全相同。

## 排错

- 启动超时：`go -C sdk/go run ./echo` 手动跑，确认第一行是 `hello`。
- 日志写 `os.Stderr`；`fmt.Println` 会打断协议帧。
