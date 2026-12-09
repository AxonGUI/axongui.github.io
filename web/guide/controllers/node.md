# Node 控制器

控制器 SDK 是独立的 npm 包 `axon-controller`（可选安装；宿主和前端都不依赖它）：

```bash
npm install axon-controller
```

装完先看清一件事：它只是**协议侧的运行时**。目标机器上要么有 `node`，要么用下面的
[SEA](#打包成单文件可执行-sea) 把控制器打成自带运行时的单文件。

## 写

```js
// echo.mjs
import { serve } from "axon-controller";

class Echo {
  constructor() { this.total = 0; }
  add(a, b) { return a + b; }
  get total() { return this._total ?? 0; }
  set total(v) { this._total = v; }
}

serve(new Echo());
```

- `serve()` 把方法登记为可调用属性、getter/setter 登记为可读写属性；`async`、`this` 绑定、
  抛出的异常都按协议回给前端。
- 一个进程可以挂多个控制器：`serve(new Echo(), new Math())` 或 `serve([echo, math])`
  （协议 v2，需要 `axon-gui >= 5.8.11`）。同进程的控制器**共享生死**——进程退出，它们一起掉线。
- 单控制器时 `serve(controller, { name: "Shop" })` 可改登记名；多控制器时用类名。

## 注册与调用

```python
from axon import AxonController, RemoteController

AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]))
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

`RemoteController` 的第二个参数是**命令**：开发期直接借 `node` 跑 `.mjs`；生产环境换成
编译好的二进制（见下一节），用户机器就不再需要 Node。

## 打包成单文件可执行（SEA）

把控制器和 Node 运行时打成一个可执行文件，用法等价于 `go build`：

```bash
node node_modules/axon-controller/build-sea.mjs --entry echo.mjs --out dist/sea/echo
```

产物（约 120 MB，Node 24）不依赖目标机器上的 `node`，直接当命令注册：

```python
AxonController.register(RemoteController("Echo", "/opt/app/bin/echo", []))
```

一个二进制挂多个控制器（协议 v2）：

```bash
node node_modules/axon-controller/build-sea.mjs --entry multi.mjs --out dist/sea/multi
```

```python
AxonController.register(RemoteControllers("/opt/app/bin/multi", []))
```

要点：

- 构建机需要 esbuild 与 postject（`build-sea.mjs` 会找本地 esbuild，postject 用 `npx`；
  离线环境用 `--postject-bin`）。
- 产物平台 = 构建机平台，**不支持交叉编译**：要 Windows 产物就在 Windows 上构建。
- macOS 注入后签名失效，脚本自动做 ad-hoc 签名；正式分发仍需证书与公证。

## 一致性套件

```bash
npx axon-conformance node echo.mjs
AXON_CONFORMANCE_MULTI="node multi.mjs" npx axon-conformance node echo.mjs   # 19 条
npx axon-conformance ./dist/sea/echo                                         # 对打包产物同样适用
```

`axon-conformance` 由 `axon-controller` 包提供；没有本地安装时用
`npx -p axon-controller axon-conformance …`。
