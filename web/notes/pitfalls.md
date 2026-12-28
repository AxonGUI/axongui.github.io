## `axon-mcp` 不是 AxonGUI 的包（7.2.0–7.3.0）

**症状**：`pip install axon-mcp` 装到的是别人发布的同名项目，导入报错或没有 `--app` 参数。

**根因**：PyPI 上 `axon-mcp` 已被无关项目占用。

**修法**：MCP 适配在 `axon.mcp`，安装 extra 后用内置命令：

```bash
pip install "axon-gui[qt,mcp]"
axon-gui mcp --app myapp:Files --transport stdio
```

## MCP 适配并入主包（7.3.0）

**症状**：`pip install axon-gui-mcp` 失败（7.2.0 的独立包未发布），或升级后 `from axon_gui_mcp import ...` / `python -m axon_gui_mcp` 找不到模块。

**修法**：安装 `pip install "axon-gui[mcp]"`（或 `"axon-gui[qt,mcp]"`），用 `axon-gui mcp --app ...` 启动；`axon-gui-mcp` 命令与 `python -m axon.mcp` 仍可用。`axon-gui` 默认安装仍不依赖 Qt/pywebview 宿主。

## Vite 开发时类型生成死循环（7.1.0 / npm 3.1.0 及以下）

**症状**：模板 `npm run dev`（Vite）启动后终端不断刷 `[types] 写入 .../axon.generated.ts`，CPU 升高、页面不再响应。

**根因**：`axon-gui/vite-plugin` 监听 `.ts` / `.py` 变化时没有排除生成器写出的文件；生成器每次运行都会重写文件（mtime 改变），于是再次触发插件，形成无限循环。

**修法**：升级到 `axon-gui>=7.1.1`（npm `^3.1.1`）。插件会忽略 `axon.generated.ts` / `js_controllers.py` / `axon_generated.rs` / `axon_generated.go`，`axon-gui types` 也不重写内容未变化的文件；`npm run types` / `npm run types:check` 继续可用。

## 类型生成只认 Python（7.1.0 及以下）

**症状**：Tauri 项目的 Rust 控制器、MyGo 项目的 Go 控制器在前端 `Axon.Xxx` 没有补全；`axon-gui types` 不会生成 `src-tauri/src/axon_generated.rs` / `host/axon_generated.go`，前端 `AxonController.register` 的控制器也没有对应的 Rust/Go 调用客户端；或者生成后 Rust 报 `file not found for module axon_generated`。

**根因**：7.1.0 之前 `axon-gui types` 只扫 Python 控制器，且 JS→Rust / JS→Go 客户端不存在；Rust 模块文件默认名是 `axon_generated.rs`，需要在 `main.rs` 写 `mod axon_generated;`。

**修法**：升级到 `axon-gui>=7.1.1`（npm `^3.1.1`；Rust 依赖 tag `v7.1.1`）。`axon-gui types` 会自动探测 `controller/`、`src-tauri/src`、`host/` 与前端源码，也可用 `--only auto|ts|py|rust|go|both|all` 指定方向；生成后在 Tauri 的 `src-tauri/src/main.rs` 加 `mod axon_generated;`，模板都带 `npm run types` / `npm run types:check`。

## Python 分发布局与 Qt 入口迁移（6.0.20 及以下）

**症状**：从 6.x 文档复制 `from axon import AxonGUI` / `AxonMagicGUI` / `AxonGUIOptions` 在 7.0 上抛 `AttributeError: ... 已从顶层移除`；脚本里的 `core-py/...` 路径不存在；`axon-gui` 的 Python 运行时分发根找不到。

**根因**：7.0.0 做破坏性布局调整：Python 运行时分发根从 `core-py/` 迁到 `hosts/python/`，Qt 宿主入口 `AxonGUI` / `AxonGUIOptions` / `AxonMagicGUI` 移入 `axon.hosts.pyside6`，顶层 `axon` 只保留宿主无关 API，不再提供兼容 re-export。

**修法**：升级到 `axon-gui>=7.0.0`（npm `^3.0.0`；Rust 依赖用 tag `v7.0.0`），Qt 宿主装 `pip install "axon-gui[qt]"`，并把导入改为 `from axon.hosts.pyside6 import AxonGUI, AxonGUIOptions, AxonMagicGUI`；仓库内命令改在 `hosts/python/` 下执行（`cd hosts/python && uv sync --extra qt --extra dev`）。`axon-shell` 0.6.0 起依赖 `axon-gui[qt]>=7.0.0`。

## 按宿主安装 extra：`pip install axon-gui` 仍会拉 Qt（6.0.19 及以下）

**症状**：只想用 pywebview 宿主（不装 Qt）的工程，`pip install axon-gui` 仍会把 `PySide6` 及整个 Qt WebEngine 装进来；或者从 6.0.20 起照旧文档装包后，`from axon import AxonGUI` 报缺少 PySide6；`axon-gui init` 生成的 pywebview 工程在 `python main.py` 时 import 不到 `axon.hosts.pywebview`。

**根因**：6.0.19 及以下 `axon-gui` 的 `dependencies` 写死 `PySide6`，宿主依赖没有拆成 extras；CLI 生成工程只写 `axon-gui` 且 vendor 运行时没复制仓库根的 `hosts/python`，生成的 pywebview 工程缺 `axon.hosts`。

**修法**：升到 `axon-gui>=6.0.20`（npm `^2.0.20`；Rust 依赖用 tag `v6.0.20`）。基础包不再依赖任何宿主：Qt 宿主装 `pip install "axon-gui[qt]"`，pywebview 宿主装 `pip install "axon-gui[webview]"`；`axon-gui init` 生成的工程按模板写 `axon-gui[qt]` / `axon-gui[webview]`，vendor 运行时会带 `axon.hosts`。`axon-shell` 0.5.8 起依赖 `axon-gui[qt]>=6.0.20`。

**自查**：`pip show axon-gui` 在未装 Qt 的环境里没有 `Requires: PySide6`；`pip install "axon-gui[webview]"` 后 `python -c "import axon.hosts.pywebview, sys; assert 'PySide6' not in sys.modules"` 通过；`pip install "axon-gui[qt]"` 后 `python -c "import axon; print(axon.__version__)"` 可导入 `AxonGUI`。

## 跨窗口调用到未就绪窗口：三宿主三种失败（6.0.17 及以下）

**症状**：`AxonCross.windows()` 里已经有某个窗口，但它页面还没完成 `AxonInit()`（例如刚开窗、页面正在加载）时，对这个窗口点名调用，三个宿主表现不一致：有的等到超时（`AxonTimeoutError`，宿主侧 `… 在 10s 内没有回包`），有的立刻报与本质无关的措辞（``web `charts` 还没有 AxonPYCall 通道`` 之类）；调用已经关闭的窗口时 Python 报 ``RuntimeError: web `x` not found``、Tauri 报 `unknown_window:x`；pywebview 的 `broadcast` 结果键是 `webName`，另外两个宿主是 `web`。

**根因**：窗口一创建就登记进跨窗口表，但「页面完成 `AxonInit()`」在三宿主里都没有单独的就绪状态；各宿主在调用路径上用「通道不存在 / 调用超时 / 页面里找不到方法」各自糊过去，广播结果的结构也没有对齐。

**修法**：升到 `axon-gui>=6.0.18`（npm `^2.0.18`；Rust 依赖 `axon-tauri-host` / `axon-controller` 用 tag `v6.0.18`）。宿主按窗口记录就绪状态（`AxonEnv.ready` 置位，页面重载 / 崩溃 / 关闭清零），目标未就绪时**立即失败**，抛 `AxonWindowNotReadyError`（`code="WINDOW_NOT_READY"`，继承 `AxonNotConnectedError`，文案 ``窗口 `x` 还没有就绪（页面还没有完成 AxonInit）``）；不存在的窗口统一 `AxonNotConnectedError`（``web `x` not found`` / 宿主侧 `窗口 x 不存在`）；`broadcast` 对未就绪窗口逐项 `{web, ok: false, error: "AxonWindowNotReadyError: …"}`、`emit` 跳过它们不计数；pywebview 广播结果键改为 `web`。JS 侧收到的是 `AxonRemoteError`，`message` 以 ``AxonWindowNotReadyError: …`` 或 ``AxonNotConnectedError: …`` 开头。

**自查**：刚开窗不等对面完成 `AxonInit()` 就 `call`，应立即得到 `AxonWindowNotReadyError`，不是等满 timeout；`broadcast` 对未就绪窗口那一项 `ok: false` 且 `error` 带 `AxonWindowNotReadyError`；`emit` 的 `count` 不含未就绪窗口；已关闭窗口报 ``web `x` not found``。

## MyGo 宿主（6.0.19）

`hosts/go/mygo` 是仓库内的 Go 模块，**不随 PyPI/npm 包发布**，需要 Go 1.27+（MyGo 的门槛）并从仓里 `go build ./cmd/axon-mygo`。它驱动系统 WebView（WebKitGTK / WebView2 / WKWebView），所以 `Axon.caps` 只声明 `window.control`、`asset`、`scheme.range`，有显示器时多 `window.screens`、压缩启用时多 `codec`；不声明 `window.multi`、`window.frameless`、`window.drag`、`window.menu`、`tray`、`renderCrash`。第二个窗口只能由宿主建（示例用 `AXON_MYGO_SECOND=1`），跨窗口调用仍走 `AxonCross`。验收脚本接到 `AXON_VERIFY=1` + `AXON_VERIFY_JS`，宿主调 `AxonHost.Command` 上报。

## Windows 上 Tauri 客户端自检乱七八糟（6.0.16 及以下）

**症状**：Tauri 宿主 + `AXON_VERIFY=1`（`AXON_VERIFY_JS` 逐页点示例卡）在 Windows 上跑时，几张示例卡只显示一行消息（`steps` 少一条）、有的卡被跳过（disabled、entries 1）、`error` 卡的错误信息串到 `property` 卡上；`fetch(axon://…)` 的资产卡读到的 `byteLength` 是 0；Linux / macOS 同一份代码全过。

**根因**：Windows 上 `on_page_load(Finished)` 会对同一文档再触发一次——AxonDocs 的 `tauri.conf.json` 窗口 `url` 写 `index.html`（Windows 下就是 `http://tauri.localhost/index.html`），宿主 `setup` 又对已在目标地址的窗口 `navigate` 了一次，WebView2 对同 URL 导航再放一次 `Finished`；`VERIFY_SCRIPT` 没有守卫，脚本被注入两遍，两个验证循环并发调 `window.__axonVerify()`，抢同一页的卡片与 `activeSink`。另外 wry 会把 `http://axon.localhost/asset/…` 还原成 `axon://localhost/asset/…` 再交给协议处理函数，而 `assets::token_from_url` 只认 `axon://asset/…` 与 `http(s)://axon.localhost/asset/…`，Windows 上资产请求全部 404（只取到 9 字节 `not found`）。

**修法**：升到 `axon-gui>=6.0.17`（npm `^2.0.17`；Rust 依赖 `axon-tauri-host` / `axon-controller` 用 tag `v6.0.17`）。`VERIFY_SCRIPT` 带 `window.__AXON_VERIFY_STARTED` 守卫（同一文档只启动一个循环），`setup` 跳过当前 URL 已等于目标 URL 的窗口，`assets::token_from_url` 接受 `axon://localhost/asset/…`。

**自查**：Windows 上跑 `AXON_VERIFY=1 AXON_VERIFY_JS=scripts/verify_tauri.js` 输出 `VERIFY PASS`；`Axon.asset()` 取回的字节数与源一致；Linux 下 `cargo test -p axon-tauri-host --lib` 4 条通过；`tauri-host-windows` 作业的「验收脚本同文档只跑一次」步骤通过。

## Rust 宿主没有宿主侧运行时 API（6.0.15 及以下）

**症状**：控制器写在 Rust 里（Tauri 宿主），能调前端（`axon_controller::js::call`），但反过来要列/开窗口、跨窗口调用、给网页发事件、读写 `AxonStore`、登记资产时，`axon_tauri_host` 里没有对应入口，只能绕路。

**根因**：6.0.15 及以下这些能力只在 Python 宿主（`AxonGUI` / `AxonCross` / `AxonEvent` / `AxonStore` / `AxonAsset`）里有，Rust 宿主只实现了「前端调宿主」与「宿主调前端」。

**修法**：升到 `axon-gui>=6.0.16`（npm `^2.0.16`；Rust 依赖 `axon-tauri-host` / `axon-controller` 用 tag `v6.0.16`）。`axon_tauri_host::{runtime, store, events, assets}` 提供 `windows` / `open_window` / `close_window`、`call_js` / `broadcast_js`、`emit` / `events::on`、`store::read` / `write`、`assets::from_bytes` 等。

**自查**：`runtime::windows()` 列出主窗口；`store::write("docs-store", "k", json!("v"))` 后 `store::read("docs-store", "k")` 返回 `"v"`；`runtime::open_window("charts", …)` 后 `runtime::windows()` 里出现 `"charts"`。

## pywebview 宿主壳原语不全 / 关窗后进程不退出（6.0.14 及以下）

**症状**：在 pywebview 宿主上用 `ShellWindow`：窗口不能最大化/还原（`window_control` 只认 5 种操作），`host.window_state(name)` 的 `minimized` / `maximized` / `fullscreen` 恒为 `null`，没有 `windowState` / `windowCloseRequested` 事件、关闭守卫不生效；或者在 pywebview 宿主上关闭窗口后进程挂住不退出。

**根因**：6.0.14 及以下 pywebview 宿主只声明了 `window.control` 的 5 种操作，`window_state` 没接事件跟踪与 GTK 读回，也没有 `windowState` / `windowCloseRequested` 事件。另外 pywebview 的 `js_bridge_call` 线程在 api 回调返回后还要调 `window.evaluate_js` 回包；GTK 销毁窗口后这次调用永不返回 → 进程不退出。

**修法**：升到 `axon-gui>=6.0.15`（npm `^2.0.15`）。pywebview 宿主 `window_control` 有 24 种操作（`flash` / `skip_taskbar` / `set_max_size` 仍抛 `AxonCapabilityError`；`begin_system_move` / `system_menu` 返回 `False` 走壳的 JS 兜底），`window_state` 11 字段同形（GTK 读回 `minimized` / `maximized` / `fullscreen`，`focused` 仍是 `null`），补齐 `windowState` / `windowCloseRequested` / `windowClosed` 与关闭守卫；关闭序列等前端 api Promise settle 后再 `window.destroy()`。

**自查**：`Axon.caps` 里 `window.control` 在；`AxonShell/tests/verify_pywebview.py` 29 条全绿；`host.on("windowState", cb)` 在最大化/还原/移动后触发；`window.drag` / `window.menu` / `tray` 仍不在 caps 里。

## 宿主能力矩阵的旧说法（6.0.13 及以下）

**症状**：按文档写 `window_state` 的字段判断时对不上：读 `state.on_top` 在 Qt 上永远是 `undefined`（pywebview / Tauri 能读到）；`state.resizable` 只在 Qt 有；`state.exists` 只在 pywebview 有；拿 `state["minimized"] === false` 当「没最小化」——在 pywebview 上它是 `null`（该宿主不报告）。或者 `Axon.caps` 里出现 `window.state`（Tauri）却找不到这个能力的定义，文档里 `window.tray` 与 `tray` 混用。

**根因**：6.0.13 及以下三宿主的 `window_state` 字段不统一（pywebview：`exists` + `on_top`，Tauri：`on_top` + `scale`，Qt：`alwaysOnTop` + `resizable`），未知窗口 pywebview 返回 `{exists: false}` 而 Qt 抛错；Tauri 多声明了一个与 `window.control` 重叠的 `window.state` cap；caps 词表里没有 `tray`。

**修法**：升到 `axon-gui>=6.0.14`（npm `^2.0.14`）。`window_state` 统一为 11 字段（`visible` / `minimized` / `maximized` / `fullscreen` / `focused` / `alwaysOnTop` / `resizable` / `x` / `y` / `width` / `height`），观测不到一律 `null`，未知窗口抛 `AxonNotConnectedError`；`window.state` cap 删除（`window.control` 覆盖）；托盘能力名是 `tray`（仅 Tauri 条件声明）。

**自查**：`host.window_state(name)` 返回的键集固定为上述 11 个；`s["minimized"] is None` 表示该宿主不报告，不要当 `False`；`Axon.caps` 里不应出现 `window.state`；`"window.tray" in caps` 为 `false`。

## Tauri 宿主缺资产 / 屏幕信息 / 加载失败诊断（6.0.12 及以下）

**症状**：Tauri 宿主上 `Axon.asset()` 生成的 `axon://` 图片打不开、`Axon.window.screens()` 拿不到（caps 里没有 `window.screens`）、页面加载失败后 `host.last_load(name)` 查不到 `ok: false`，或者错误文案与 Python 宿主不一样。

**根因**：Tauri 宿主是最后对齐 Python 宿主的；6.0.12 及以下它没有资产协议、屏幕信息，也不记录加载结果。协议层的 `method_not_found` / `property_not_found` 当时直接透出内核原文。

**修法**：升到 `axon-gui>=6.0.13`（npm `^2.0.13`；Tauri 模板把 `axon-tauri-host` / `axon-controller` 的 tag 钉到 `v6.0.13`）。

**自查**：`Axon.caps` 里应出现 `asset`、`scheme.range`、`window.screens`；对不存在的属性调一次，应抛 `RuntimeError: Property … of Controller … of Web … not found` 且 `e.detail` 以 `Traceback (most recent call last):` 开头。

## 外部控制器往 stdout 打日志：协议帧被污染（5.8.8 起）

**症状**：注册了 Node/Go 控制器后第一次调用就报「第一行不是 hello」或「协议版本是 …」，
但手动跑同一个命令看起来正常。

**根因**：协议 v1 用 stdio 传 JSONL，**stdout 只走协议**。控制器的日志框架（`console.log`、
Go 的 `fmt.Println`、C# 的 `Console.WriteLine`）默认也写 stdout，于是 hello 之前先出现一行日志，
宿主把日志当成帧解析。

**修法**：控制器启动时把日志重定向到 stderr（Node：`console.log = console.error` 或直接用
`process.stderr.write`；Go：`log.SetOutput(os.Stderr)`；C#：`Console.SetOut(Console.Error)`）。
宿主会把子进程的 stderr 原样转发到自己的 stderr。

**自查**：`node echo.mjs </dev/null | head -1` 应当恰好是 `{"op":"hello",...}`。

## `catch` 到的 `e.message` 只剩一行，traceback 在 `e.detail`（5.8.6 起）

**症状**：把 `e.message` 直接写进日志/弹窗的代码，升级到 5.8.6 后只看到 `ValueError: ...` 一行，找不到出错位置；或者代码里断言 `e.message` 含 `File "..."` 就不再成立。

**根因**：以前 Python 把整段 `traceback.format_exc()` 原样送给前端，`e.message` 是以 `Traceback (most recent call last):` 开头的多行文本——关键那行在最后。5.8.6 改成「一行摘要 + 换行 + 完整 traceback」，前端 `AxonRemoteError.message` 取首行，其余进 `detail`。

**修法**：升到 `axon-gui>=5.8.6`（npm `^1.5.4`）。要全文用 `e.detail`；只要判类型就继续读 `e.message` 首行（现在是 Python traceback 的尾行样子）。

**自查**：`catch (e) { console.log(e.message, e.detail) }`——`message` 里不该再有换行，`detail` 里应有 `Traceback (most recent call last):`。

## 读属性（`type=get`）的返回值：大值不压缩、撞名桶会被前端解开（5.4.3 – 5.8.4）

**症状**：控制器**属性**（不是方法）的值 ≥256KB 时一直明文过桥，带宽白花；更麻烦的是属性值恰好是单键 `{"__axon_gz": "<合法 base64>"}` 对象时，前端会真的 gunzip 它——读到的不是那个对象，而是解压出来的东西。

**根因**：前端 `returnReceiverDecoded` 对**所有** `resolve` 都解压，而 Python 侧只有方法调用这一支走了 `_maybe_encode`，`type == "get"` 分支漏了。于是「解压」与「压缩」在两个方向上不对齐。

**修法**：升到 `axon-gui>=5.8.5`（npm `^1.5.3`）。同一版把前端解压失败从静默透传改成 `console.warn`，排查时能看出「拿到的不是原值」。

**自查**：在 5.8.5 上跑验证台的 `codec/getvar_big_prop` 与 `codec/getvar_escaped_prop`；或在 5.8.4 上让某个属性返回 `{"__axon_gz": "<gzip('hi') 的 base64>"}`，前端读到的是字符串 `hi` 就说明撞上了。

## Python 调 JavaScript 时，大参数被当成压缩块交给用户函数（5.4.3 – 5.8.3）

**症状**：`Axon(web).SomeController.fn(bigString)`，当 `bigString` ≥256KB 且可压缩时，JS 侧函数收到的不是字符串，而是 `{__axon_gz: "<base64>"}` —— `typeof x` 是 `object`、`x.length` 是 `undefined`，接着 `x.slice(...)` 直接抛错。小参数、压不动的字符串都正常，所以常常只在某个大文本场景才炸。

**根因**：5.4.3 引入压缩时，Python 侧 `AxonPYCall._call` 会在 `_js_codec` 为真时把参数压成压缩块，但前端 `AxonPYCallHandler.onCall` 从未解压。那次提交的说明写「出站入站四个方向都接上」，实际 `core-js/lib/AxonPYCallHandler.ts` 一行没改；当时的 `js2py/big_string` 只验长度，正好盖住了这个洞。

**修法**：升到 `axon-gui>=5.8.4`（npm `^1.5.2`；现在建议直接上 `>=5.8.5`，见上一条）。同一版补上了 JS 方法返回值的压缩，用能力位 `supports_codec_ret` 把关——与老后端/老前端混用时自动退回明文。

**自查**：在 5.8.4 上跑验证台的 `codec/py2js_large_arg`；或把参数换到 256KB 以下对比。

## twoslash 的类型是常驻显示，不是悬停

**症状**：代码块里写了 `// ^?`，页面上那个类型说明一直挂着不走，悬停反而没有浮层。

**根因**：`^?` 在 twoslash 里是「查询（query）」，语义就是**常驻显示**——`style-rich.css` 里 `.twoslash-query-persisted .twoslash-popup-container { opacity: 1 }` 直接把它钉住了。悬停浮层只作用于普通的 `.twoslash-hover` 片段（`:hover` 才 `opacity: 1`）。

**修法**：想要悬停效果就别写 `^?`，只给代码块加 `twoslash` 标记；这样块里每个标识符都会变成可悬停的 token。

## 代码块文件名栏和类型悬停一起失效（VitePress alpha.21）

**症状**：升级到 `vitepress 2.0.0-alpha.21` 后，` ```ts [app.ts] ` 的文件名栏不再出现；照官方写法加 `markdown.codeTransformers` 跑 twoslash，产物里也没有任何 `twoslash-*` 标记。

**根因**（两件事都出在 VitePress 的渲染顺序上）：
1. `preWrapperPlugin` 在 `markdown.config(md)` **之后**才安装，并且它先把 `token.info` 里的 `[app.ts]` 删掉，所以挂在 `md.renderer.rules.fence` 上的钩子拿不到方括号；
2. `markdown.codeTransformers` 确实进了 `md.options`，但这版构建链的 `highlight()` 闭包没有读到它，transformer 一次都不会执行。

**修法**（`web/.vitepress/config.mts`）：不再挂 fence 规则，改成包 `md.renderAsync`——
- 渲染前扫一遍源码：带 `[文件名]` 的块拆出文件名、写成一行 `<div class="axon-file">`；带 `twoslash` 标记且含 `// ^?` 的块用 `createHighlighter` + `transformerTwoslash({ renderer: rendererRich() })` 直接渲染成 HTML，源码里留一个 `<div data-axon-slot="N"></div>` 占位；
- 渲染后把占位替换回 HTML。

**两个附带坑**：
- HTML block 必须以空行结束（CommonMark）。文件名栏 `div` 和后面的三反引号之间没有空行，整段代码会被当原始 HTML 塞进模板，Vue 报 `Element is missing end tag`；
- twoslash 的 `// ^?` 必须紧贴被查询的那一行、并且列号对准 token；查询放在多行调用结束的 `});` 下面会报 `The request on line N for quickinfo via ^? is in a removal range`。

**顺带**：浮层用 `rendererRich()`（内容内联进 HTML），不要用 `@shikijs/vitepress-twoslash` 的 floating-vue 版本——那条路依赖 Vue 运行时插槽，静态产物里浮层是空的。

# 已知坑与修复

这一页记录「写完没跑过」的那批语法糖在被真实依赖跑起来之后暴露的问题。每一条都写清
**症状 → 根因 → 修法**，方便对照旧版本代码或踩到同类问题时定位。

## JS 端

### `await Axon.Ctl.prop` 永远不返回（旧版）

- 症状：`await Axon.TestController.counter` 挂住，`Promise` 永不 settle；`.then(cb)` 却正常。
- 根因：`Axon.ts` 里对象字面量成员 `then: () => {...}` 是**箭头函数**，它忽略 `then` 的两个参数，
  Promise 的 resolve 永远传不出去（`await` 依赖的正是这个 `then`）。
- 修法：改写成 `then(onFulfilled, onRejected) { return promise.then(onFulfilled, onRejected) }`，
  `catch`/`finally` 同理。

### 普通浏览器里 `AxonInit()` 直接抛错

- 症状：没有 Qt 通道时整页白屏，控制台 `TypeError: Cannot read properties of undefined`。
- 根因：`initChannels()` 连接失败时只 `console.error` 然后照常 resolve，后继 `AxonPYCallHandler.init()`
  去读 `AxonChannels.AxonPYCall` 就炸了；调用方无从知道「现在有没有后端」。
- 修法：`initChannels()` 返回 `IAxonChannelStatus`，`AxonInit()` 返回
  `{connected, ready, reason, objects, error}`；未连通就直接返回 `ready: false`，不再抛错。
  文档站「纯说明书 / 可交互」两种形态就靠这个返回值切换。

### 第二个 `@AxonController()` 复用了第一个类名

- 症状：两个类都用默认 id 时，后一个覆盖前一个，JS 端调不到。
- 根因：装饰器闭包里的 `id` 被 `if (id === undefined) id = controller.name` **改写**，
  第二次调用时 `id` 已经不是 `undefined` 了。
- 修法：`const controllerId = id !== undefined ? id : controller.name`。

### Qt 事件名对不上

- 症状：`AxonEvent.addListener("dragMove", ...)` / `"dragLeave"` 永远收不到。
- 根因：Python 侧派发的是 `"dragMove"`、`"dragLeave"`（`AxonGUI.py`），JS 类型定义里写的是
  `"dragMoveEvent"`、`"dragLeaveEvent"`。
- 修法：统一为 Python 侧的短名，`AxonQtEventMap` 同步改。

## Python 端

### `Axon("w").Ctl` 直接 `RecursionError`

- 症状：`ax = Axon("w1"); ax.JSCallPYController` → `maximum recursion depth exceeded`。
- 根因：`JSController.__init__` 里 `self.web_name = ...` 走 `__setattr__` → 转 `setVar` →
  `__getattr__` → 又读 `self.web_name` → 递归。
- 修法：`__init__` 里用 `object.__setattr__`；`__setattr__` 只发 `setVar` 并把 Future 存
  `_last_future`（旧版 `.result()` 在主线程会死锁）。

### `await Axon(w).Ctl.prop` 抛 `TypeError: __await__() returned non-iterator`

- 根因：`__await__` 直接 `return future.result()`，返回的是**值**，不是迭代器。
- 修法：`return asyncio.wrap_future(self._ensure_get()).__await__()`。

### Python 端 `await` 不了回调 Future

- 症状：`await Axon(w).JSBridge.echo("hi")` → `TypeError: object Future can't be used in 'await' expression`。
- 根因：`concurrent.futures.Future` 本身不实现 `__await__`。
- 修法：新增 `AxonFuture(Future)`，`__await__ = asyncio.wrap_future(self).__await__()`，
  `_call` 统一返回它。

### 装饰器只注册第一个窗口

- 症状：`@AxonController(["webA", "webB"])` 之后只有 `webA` 能调到。
- 根因：`return cls` 写在了 `for web_name in web_names` 循环体里。
- 修法：循环结束再 `return cls`。

### 新窗口找不到 `AxonEvent` 控制器

- 症状：JS `dispatchPYEvent` 之后 Python 监听器没反应，Python 侧报
  `RuntimeError: Controller AxonEvent of Web testWeb not found`。
- 根因：`AxonEvent` 是**实例**注册到 `"*"`（`AxonController.register(AxonEvent, id="AxonEvent")`），
  而 `auto_register` 只合并「类注册表」，实例注册表里的 `"*"` 不会被后来创建的窗口继承。
- 修法：`AxonJSCallHandler` 新增 `globalControllers`，`register(..., "*")` 时记进去，
  `auto_register(web)` 时先铺全局实例再铺类实例。

### `AxonInit()` 之后立刻派发 `loadFinished` 会丢事件

- 症状：页面首次加载时计数 `0`，刷新一次才有。
- 根因：Qt 的 `loadFinished` 比前端握手更早触发；此时 JS 的 `AxonPYCall.onCallSignal` 还没 connect，
  消息发出去没人接。
- 修法：双向报到。JS 初始化完成后调 `AxonEnv.ready()`（新增的 `@Slot()`），Python 侧
  `AxonGUI` 用 `_page_loaded` + `_js_ready` + `_load_finished_dispatched` 三个标记，
  两者齐备才 `QTimer.singleShot(0, ...)` 派发一次。

### `AxonStore` 的 id 被套了两层

- 症状：`new AxonStore("demo")` 之后 JS 侧 map 的 key 变成 `__AxonStore___AxonStore_demo____`。
- 根因：Python 侧 `createStore` 传的是 `self.controller_id`，而 JS 侧 `createStore(id)` 会把它当 store id。
- 修法：传 `self.id`。

### `AxonStore.shared` 加不了窗口

- 症状：`AttributeError: 'dict_keys' object has no attribute 'append'`。
- 根因：`SharedAxonStore.web_names` 是只读 property（返回 `AxonGUI.windows()`），
  继承来的 `add_web` 却去 `append`。
- 修法：内部统一改 `self._web_names`；`SharedAxonStore.web_names` 返回 `list(...)`。

### Python 侧写 Store 不同步到 JS

- 症状：`store.foo = 1` 之后 JS `prop("foo").get()` 还是旧值。
- 根因：`AxonStoreProperty.__set__` 是描述符死代码（实例上没有类属性引用它），
  而 `AxonStoreBase.__setattr__` 又把所有属性直接写进 `__dict__`。
- 修法：`AxonStoreProperty` 变成「`_value` + `get()/set()/setFromPeer()/value`」的普通对象，
  `AxonStoreBase.__setattr__` 把非保留字段路由到 `self.prop(name).set(value)`。

### `AxonMagicGUI.run()` 报 `AttributeError: instance`

- 根因：`instance: "AxonMagicGUI | None"` 只是**类型注解**，没有赋值，类属性并不存在。
- 修法：显式 `instance: AxonMagicGUI | None = None`，`run()` 用 `is None` 判断。

### 页面先 load 再挂 QWebChannel（竞态）

- 症状：偶发 `qt init fail`，刷新才好。
- 根因：`AxonWebEngineView.__init__` 先 `self.load(url)`，之后才 `setWebChannel()` 与 7 个 settings。
- 修法：把 `load()` 移到初始化末尾。

## 环境类

- **必须装 `libxkbfile1`**，否则 `import axon` 就 `ImportError`（`AxonEngineView` 导入
  `QtWebEngineCore` 时缺系统库）。
- **无头环境跑验证台**要设 `QT_QPA_PLATFORM=offscreen` 与
  `QTWEBENGINE_CHROMIUM_FLAGS="--no-sandbox --disable-gpu --disable-dev-shm-usage"`。
- **窗口不可见时定时器会被节流**：offscreen 下 `setTimeout(100)` 实测 ~400ms 才回调，
  所以「超时用例」的服务端 sleep 要给 3 倍以上余量。

## 文档站自身踩过的坑（做示例 UI 时）

- **`v-if` / `v-else` 换掉按钮节点，自动化脚本会误判**：运行按钮展开后换成另一个 `<button>`，
  外部脚本捕获到的旧节点 `disabled` 一直是 `false`，于是示例还在跑它就开始读消息流，
  读到的结论行是空的。修法：始终用同一个节点，只改文案与禁用态。
- **`runJavaScript` 回调拿不到 JS 对象**：返回 `{a:1}` 这种对象在 PySide6 里回调收到的是空/
  不可用值，必须先 `JSON.stringify` 再在 Python 侧 `json.loads`。
- **离线模式（普通浏览器）不能用按钮禁用来表达「没后端」**：按钮禁用还需要用户理解为什么，
  而且这行文案在纯网页里毫无意义。改成「依赖后端的 UI 只在 `connected` 为真时渲染」，
  网页里那块根本不存在。

## `axon-gui init` 装成包之后生成的项目是残的

- 症状：`pip install axon-gui` 之后跑 `axon-gui init myapp`，生成的项目里没有
  `vendor/axon-core/dist`（也没有 `vendor/axon-py`），`npm install` 直接 `TS2307: Cannot find module 'axon-gui'`。
- 根因：`cli.py` 只在"当前包位于仓库里"时才做 vendor；装成包运行时走的是另一条分支，只拷了模板。
- 修法：两条分支合成一条——包外运行时从 GitHub main 归档取 `template/` + `core-js/` + `hosts/python/`，
  再统一做 vendor；`core-js/dist` 提交进仓库（并在 CI 里校验与 `lib/` 同步），归档里没有时退回
  npm 上同版本的预构建产物。

## 打包成 windowed exe 后页面一片空白（ERR_EMPTY_RESPONSE）

- 症状：`AxonDocs.exe` 双击打开，窗口出来了、标题也对，但内容区是
  `该网页无法正常运作 / 127.0.0.1 未发送任何数据 / ERR_EMPTY_RESPONSE`。
  开发态 `python scripts/main.py` 完全正常，CI 里的 `--smoke` 也是绿的。
- 根因：windowed 打包（PyInstaller `--windowed`）没有控制台，`sys.stderr` 是 `None`；
  而 `SimpleHTTPRequestHandler` 每处理一个请求都会调 `log_message()`，旧实现直接
  `sys.stderr.write(...)`，于是每个请求都在写日志这一步抛 `AttributeError`，
  连接被直接关掉 —— 浏览器看到的就是「服务器没返回任何数据」。
  CI 的 `--smoke` 跑在带控制台的 shell 里，`stderr` 有值，所以照样通过。
- 复现（不打包也能验）：
  ```python
  sys.stderr = None            # 模拟 windowed exe
  urllib.request.urlopen(url)  # 旧实现 -> RemoteDisconnected
  ```
- 修法：`docs/server.py` 的日志写入口做空值兜底（还支持 `AXON_DOCS_LOG=路径` 落文件），
  并且 `handle_one_request()` 兜住处理异常，改用 500 而不是静默断连。

## 客户端「窗口大得离谱」/「第一次启动很慢」

- 窗口：原来写死 `view.resize(1280, 840)`。1280×800 的虚拟机、1080p + 125%~150% 缩放的笔记本
  都比它小，结果窗口超出屏幕、标题栏被顶到屏幕外。修法：按 `screen.availableGeometry()`
  收缩到 94% 并居中（`scripts/main.py: fit_to_screen`）。
- 启动：PyInstaller `--onefile` 每次启动都要把 200+ MB 解压到 `%TEMP%\_MEIxxxx`，再等
  Defender 扫一遍，冷启动必然慢。修法：改成目录形态（`--onedir`，默认），exe 与依赖留在原地，
  秒开；确实需要单文件时再显式 `--onefile`。

## `axon://` 拖视频进度条：以为要自己实现 Range，其实 Qt 已经做了

- **最初的判断错了**：以为 `QWebEngineUrlRequestJob` 拿不到请求头，所以 `axon://` 做不了分段响应。
  实测 `requestHeaders()` 是 `dict[QByteArray, QByteArray]`，`Range` 就在里面，而且 **QtWebEngine
  自己会处理它**——你把完整设备交给 `job.reply()`，它会把设备 seek 到区间起点、只读区间长度，并生成
  `206 Partial Content` + `Content-Range`。4096 字节的资产请求 `bytes=100-199` 得到
  `{status: 206, len: 100, cr: "bytes 100-199/4096"}`。
- **所以别自己再切一刀**：如果我们同时设 `Content-Range`/`Content-Length` 响应头，Chromium 会把区间
  再套一层，进程 **core dump**（实测必现）。
- **两个必须自己处理的边界**：
  1. **越界区间**（`bytes=999999-` 但文件只有 300000 字节）：不能交给 Qt——它 `QBuffer::seek` 到越界
     位置后整个进程 **abort**。修法：解析出起点 ≥ 文件长度时提前 `job.fail(RequestFailed)`（浏览器侧
     看到的是 `400`，不是 206）。
  2. **后缀区间**（`bytes=-50`）：Qt 会按末尾 50 字节算出正确的 `Content-Range`，但读的时候仍从设备
     当前位置开始，于是正文是文件头、头写的是文件尾。修法：后缀区间自己把设备 `seek(start)` 再 reply。
- **不实现的**：多区间（`bytes=0-99,200-299`，multipart/byteranges）按整份回 `200`，RFC 允许。
- **验证台**：`hosts/python/tests/run_media_tests.py`（11 条，真 `<video>` + 4 个 fetch 区间），核的是
  「跳转后 `currentTime` 落在目标」「`seekable` 覆盖全段」「切出来的字节首末位对得上」而不是只看状态码。

## 为什么 Python 的类型提示不用 pyright

试过 `pyright-langserver --stdio` + 手写 LSP 客户端（`initialize` / `didOpen` / `hover`，并应答 `workspace/configuration`）：

- 同一份文件用 `pyright` CLI 能解析 `from axon import AxonAsset`（`extraPaths` 指向 venv 的 site-packages），
  走 LSP 却一直返回 `(import) AxonAsset: Unknown`
- `pyrootconfig.json` 的 `venvPath`/`venv`、`initializationOptions.settings.python.analysis.extraPaths`、
  按 section 应答 `workspace/configuration` 都试过，无效

所以改成「静态分析 + 反射」：自己解析块里的 `ast`，再对 import 进来的符号反射真实安装的包。
好处是确定、快（200ms 出全站）、不依赖语言服务；代价是只能解析「块里定义的 + 从 axon 导入的」符号，
局部变量和复杂泛型不展开——这也正好符合「类型提示是为了展示」的目的。

## 自己渲染的代码块要补回 VitePress 的容器

twoslash / Python 悬停这两条路径是「自己用 shiki 渲染好 HTML 再塞回去」，绕过了 VitePress 的 `preWrapper`。
后果是代码块没有 `div.language-xx` 容器：没有背景色、没有圆角、没有语言标签和复制按钮，
看起来像「代码直接摊在页面正文里」。

修法：塞回去之前自己套一层，与 `preWrapper` 的输出保持一致：

```html
<div class="language-js" dir="ltr"><button title="Copy code" data-copied="Copied" class="copy"></button><span class="lang">js</span><pre class="shiki … twoslash">…</pre></div>
```

背景来自 `.vp-doc div[class*=language-]`，文件名栏的圆角来自 `.axon-file + div[class*="language-"]` —— 少了这层容器，两条样式都落空。

## 悬停框里的签名没有颜色 / JSDoc 的 Markdown 原样显示

两个症状，两个不同的原因，都是「内容有了、但没走渲染」：

1. **Python 悬停框的签名是纯文字。** `pythonHoverTransformer` 只把分析出来的签名当文本塞进
   `code.twoslash-popup-code`，从来没让 shiki 渲染它，所以没有语法颜色。
   修法：构建时先对每条悬停文本单独跑一次 `codeToHast({ structure: "inline" })`，把 token 节点塞进浮层；
   注意 `structure: "inline"` 时 `hast.children` 直接就是 token 列表（不是 `<pre><code>`），
   取 `children[0].children` 会拿到空。
2. **JS 悬停框里的 JSDoc 是 Markdown，但显示成 `**星号**` 和反引号。**
   `rendererRich()` 的 `renderMarkdown` 默认是「原样输出」的 pass-through，
   必须自己传一个把 Markdown 转 hast 的函数（我们用 `md.render` / `md.renderInline` + 一个小的 HTML→hast 转换）。
3. 顺带一个内容问题：类的 `__doc__` 会沿 MRO 继承，`AxonGUI` 因此拿到 `QWebEngineView` 的文档，
   悬停框里多出一行不相干的签名。只取 `cls.__dict__["__doc__"]`（自己写的）即可。

另外 `npm run pyhover` 要用**装了 axon-gui 的解释器**跑（`AXON_PYTHON=...`）。
用系统 python3 跑不会报错，只是解析不到从 `axon` 导入的符号，277 条会静默掉成 57 条——脚本现在会直接拒绝并提示。

## 宿主适配的导入路径（6.0.7 起）

6.0.7 把宿主适配收成包：`axon.hosts.qt` / `axon.hosts.pywebview` 的导入**不变**，但
`axon.hosts.qt_magicgui` 已不存在——`AxonMagicGUI` 改从 `axon.hosts.qt.magicgui` 导入
（7.0 起从 `axon.hosts.pyside6` 导入：`from axon.hosts.pyside6 import AxonMagicGUI`）。前端传输的源码路径也变成
`core-js/lib/hosts/{qt,pywebview,tauri}.ts`；包导出名（`QWebChannelTransport` 等）不变。

## 悬停框里冒出一行 `<!--::markdown-it-async::…-->`

VitePress 2 用内置的 `markdown-it-async` 让 markdown 插件可以异步：异步高亮还没回来时先写
`<!--::markdown-it-async::<id>::-->` 占位注释，`renderAsync()` 末尾再逐个替换成高亮结果。
官方页面渲染永远走 `renderAsync`，所以正常不会看见它。

我们的悬停说明是在 **twoslash 的同步钩子**里渲染的（`rendererRich` 的 `renderMarkdown`
必须是同步函数，返回节点数组），只能调同步的 `md.render()` —— 拿到的就是带占位注释的
中间结果（库会打印 `Please use md.renderAsync instead`）。

修法不是"字符串替换注释"，而是让 HTML→hast 走官方解析器：`hast-util-from-html` 会把注释
解析成独立的 `comment` 节点，过滤掉 `type === "comment"` 即可，代码正文本来就在 `<code>`
里不受影响。附带的 `.lang` 语言标签与 `button.copy` 是 VitePress fence 包装自带，浮层里
`display:none`。

## 悬停浮层里的字特别小（10px 左右）

官方样式 `.twoslash .twoslash-popup-docs { font-size: 0.8em }` —— 浮层原本在代码块内部，`0.8em`
是相对**代码块字号**（VitePress 约 14px）算的，所以看着是「比代码小一圈」。

我们把浮层搬到 `body` 之后，`em` 改相对外层容器；外层当时又写了 `font-size: 0.8rem`，
于是 0.8 × 0.8rem ≈ 10.2px —— 两重缩小，比官方还小。

修法：浮层里用绝对字号（代码行 13px、说明 13.5px/1.7、内边距 8px 12px），不再依赖 `em` 链。

## 悬停 `Axon` 显示 `any`

`Axon` 是运行时 Proxy：控制器名、方法名只有跑起来才知道，所以包里 `AxonFacade` 的定义是
「有生成物就按签名表来，没有就是 `any`」（`axon-gui/dist/Axon.d.ts` 里 `AxonControllers`
是空接口）。静态 `any` 是设计，不是漏了类型。

想让文档里的悬停有真实签名，就用类型生成器补上那张表：

```bash
cd web && AXON_GUI=axon-gui npm run types   # 等价于 axon-gui types --only ts --ts-out web/axon.generated.d.ts
```

再在 twoslash 里把它塞进虚拟文件系统（`config.mts`）：

```ts
twoslashOptions: { extraFiles: { "axon.generated.d.ts": axonGeneratedDts } }
```

悬停 `Axon.DemoController.add` 就会显示 `function add(a: number, b: number): Promise<number>`。
注意只有**文档站真实控制器**里的名字才有类型（`DemoController`）；代码示例里虚构的
`Axon.Users`、`Axon.Calc` 仍然是 `any` —— 它们在真实应用里不存在，硬写一份签名表反而是假精确。

## PyPI 拒绝上传：`Framework :: PySide6` 不是合法 classifier

**症状**：tag 打好、artifact 也 build 成功，`pypa/gh-action-pypi-publish` 报
`400 Bad Request … 'Framework :: PySide6' is not a valid classifier.`，PyPI 上还是旧版本。

**根因**：classifier 是 PyPI 那边**白名单**里的字符串，拼错/自创一个就直接 400。PyPI 的 trove 列表里根本没有 PySide6 这一项（只有历史的 `Framework :: PySide` / `:: PySide2`）。

**修法**：从 `classifiers` 里删掉该项。以后加任何 classifier 前先查
`https://pypi.org/classifiers/`；`Typing :: Typed`、`Programming Language :: Python :: 3.13` 都是合法项。

## TypeScript 7 没有 JS Compiler API，打包插件起不来

**症状**：`npm run build` 在 `vite build` 阶段直接失败：
`The installed "typescript" package does not provide the JavaScript Compiler API (this happens with TypeScript 7+)`。

**根因**：TS 7 是原生（Go）重写版，只保留 `tsc` 命令行，不再导出供工具链调用的 JS API；`vite-plugin-dts`（底层 unplugin-dts）要靠这个 API 读 tsconfig / 生成声明。

**修法**：按报错提示装一份旧的 API 包当 tooling fallback——
`npm i -D @typescript/typescript6`。之后 `tsc` 仍走 TS 7，插件走 TS 6 的 API，两边都正常。

## Vite 8 换 rolldown 后不再带 esbuild

**症状**：验证台 `run_web_tests.py` 直接 `SystemExit`：`缺少 esbuild: 先执行 npm ci`——但 `npm ci` 刚跑过、依赖装得好好的。

**根因**：验证台脚本要 `core-js/node_modules/.bin/esbuild` 把前端打成浏览器包。以前这个二进制是 vite 5 的**传递依赖**；vite 8 改用 rolldown，不再安装 esbuild。

**修法**：把 `esbuild` 写成 `devDependencies` 里的显式依赖。教训是通用的——**验证台依赖的二进制，不能靠别的工具的传递依赖**，否则上游换个打包器就静默缺件。

## `astral-sh/setup-uv` 没有浮动的主版本标签

**症状**：把 workflow 升到 `astral-sh/setup-uv@v10`，job 在 "Set up job" 阶段就 failure，看不出原因。

**根因**：该仓库只对早期版本打了 `v5`/`v7` 这类浮动主标签；`v10` 这个 ref 不存在（REST 查 `git/ref/tags/v10` 返回 404），必须写完整版本 `v10.4.0`。

**修法**：钉完整版本号。升级 Actions 前先用 `GET /repos/{owner}/{repo}/git/ref/tags/{tag}` 确认该 ref 真的存在，别照抄 major 写法。

## 刚发布的版本，uv 会从缓存里说「没有这个版本」

**症状**：PyPI 上 `axon-gui 5.7.2` 已经能查到，`uv pip install "axon-gui==5.7.2"` 却报
`Because there is no version of axon-gui==5.7.2 … unsatisfiable`。

**根因**：uv 的索引缓存（以及本机配的镜像）还没刷新；解析时看到的是旧快照。

**修法**：加 `--refresh`（或 `--no-cache`）重试。验证"刚发的包能不能装"要用干净环境 + `--refresh`，否则会把缓存问题误判成发布失败。

## 刚发布的版本，pip 索引还没跟上（CI 里 `>=` 断言报 No matching distribution）

**症状**：`https://pypi.org/pypi/axon-gui/<v>/json` 已经 200，另一个仓的 CI 里
`pip install "axon-gui>=<v>"` 却报
`Could not find a version that satisfies the requirement axon-gui>=5.8.9`。

**根因**：`/pypi/<pkg>/<v>/json` 能读到该文件，不等于项目级索引（`/pypi/<pkg>/json` 的
`releases`）已经包含它；`>=` 解析走的是后者，通常晚 1–3 分钟。

**修法**：等 `/pypi/<pkg>/json` 的 `releases` 里出现该版本再 rerun 失败 job；
判断"是否真的上架"用版本级 URL，判断"pip 能不能装到"用项目级 `releases`。

## Angular 不能一次跨两个大版本升级

**症状**：`npx @angular/cli@22 update @angular/core@22 …` 报
`Updating multiple major versions of '@angular/core' at once is not supported`。

**根因**：Angular 的迁移脚本只按「相邻大版本」设计。

**修法**：一版一版升：先 `update @angular/core@21 @angular/cli@21 …`，跑通构建，再升 22。每步都要重新 `npm install` 让 peer 依赖（如 TypeScript 版本）跟着变。

## 关窗口时在飞调用不了结：等 `destroyed` 等不到

`deleteLater()` 排的销毁要等事件循环走到空闲才执行，而 `QCoreApplication.processEvents()`
**不处理 `DeferredDelete` 事件**（这是 Qt 的明确规定）。所以把「窗口没了 → 把发给它的在飞调用
了结掉」挂在 `destroyed` 信号上，在验证台里永远不触发、在真机上又太晚。

正确做法是在 `_forget_window()`（`closeEvent` 会调）里直接了结。

## CI 里写 `macos-13`：任务永远排队，不报错

GitHub 已经退役 macOS 13 的 Intel 镜像。把它写进 `runs-on` 的矩阵里不会失败——**任务就是一直
queued**，容易误判成「排队慢」而白等半小时。现役的 x86_64 标准镜像是 `macos-15-intel`，
arm64 是 `macos-latest`。

顺带一条：macOS 上跑 Qt WebEngine 用 `QT_QPA_PLATFORM=cocoa`，不要用 `offscreen`——
offscreen 平台的 `isExposed()` 也会返回 True，用它做「窗口是否真的出现」的判据会得到假绿。

## 声明了「支持」但没有实现（5.4.x–5.8.16）

`Axon.caps` 曾经报出 `window.frameless` / `window.tray` / `window.drag` / `devtools`，
但框架里没有任何一条路径真正实现它们：Qt 只把拖拽区域存进 `_axon_drag_regions` 就再无消费方，
pywebview 的 `window_state` 只回 `{exists}`。应用据此写「有就启用」的分支，在真机上等于拿到空承诺。

5.8.17 起：未实现的能力不声明；`set_drag_regions` 从宿主契约删除；pywebview 补上
`frameless`／完整 `window_state`／`screens`。判断「能不能用」只看 `Axon.caps`，不要再按宿主猜。

6.0.12 起 Qt 的 `window.frameless`／`window.drag`／`window.menu` 有了真实实现（消费方 AxonShell 0.5），重新出现在 caps 里；`window.tray`／`devtools` 仍无实现、不声明。6.0.14 起托盘的能力名是 `tray`（仅 Tauri 在真的建出托盘时声明），`window.tray` 从来不是能力名；`window.state` 这个 cap 已删除。

## `await Axon.控制器` 报 `Property then of Controller … not found`

**症状**：`const calc = await Axon.Calc;` 抛 `Property then of Controller Calc of Web … not found`，或者 Promise 永远不 settle（取决于调用形态）。5.8.3 之前必现。

**根因**：控制器级代理为了让 `await Axon.Calc.counter` 能读属性，对**任何**属性都返回一个挂过 `then/catch/finally` 的函数。于是 `await Axon.Calc` 触发 Promise 规范化 → 读 `then` → 拿到函数 → 认定它是 thenable → 调用它 → Python 侧收到一次「取控制器 Calc 的 then 变量」，报错或挂死。

**修法**（框架 5.8.3）：控制器级代理与根 `Axon` 对 `then` 与 `Symbol` 返回 `undefined`。按 Promise 规范，`then` 不可调用即视为非 thenable，`await Axon.Calc` 直接落定成代理本身。属性级 thenable（`await Axon.Calc.counter`）保持不变。

**代价**：名字叫 `then` 的控制器或属性在 JS 侧取不到（`Axon.then === undefined`）。这是 Promise 协议占用的名字，任何 thenable 都得让路。

**验收**：`tools/accept_proxy_await.py` 5/5（真 QWebChannel）：落定、落定后 `.list()` 能调通 Python、不再抛 then 的错、属性级读仍报 NOT_FOUND（负对照）。
