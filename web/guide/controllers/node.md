# Node 控制器

`axon-gui` 的 npm 包里带一个控制器运行时，不用再装别的 npm 包；但**用户机器上要有 `node`**（宿主只是拉子进程，不内嵌 V8）。

## 写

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

`serve()` 把实例上的方法自动登记为可调用属性、其余字段登记为可读写属性；
`async` 方法、`this` 绑定、抛出的异常都会按协议回给前端。

## 注册与调用

```python
AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]), id="Echo")
```

```js
await Axon.Echo.add(1, 2);   // 3
Axon.Echo.total = 9;
await Axon.Echo.total;       // 9
```

## 一致性套件

```bash
node node_modules/axon-gui/sdk/node/conformance.mjs node echo.mjs
```

14 条断言，不依赖 Qt；绿了即视为协议接对。

## 排错

- 启动超时：手动跑 `node echo.mjs`，确认第一行是 `hello` 的 JSON。
- 日志写 `console.error`（stderr）；`console.log` 会打断协议帧。
