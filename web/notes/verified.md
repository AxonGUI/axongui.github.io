# 接口验证记录

这份记录来自仓库内的自动化验证台 `hosts/python/tests/`，不是手写清单：脚本会用真实的
`QWebEngineView` + 真实的 `QWebChannel` 加载页面，把两条通道、属性、事件、Store、主线程任务
逐条跑一遍，结果写进 `hosts/python/tests/last_report.json`。

复现命令：

```bash
cd hosts/python && uv sync --extra qt --extra dev   # 首次: 装 Python 3.12 + PySide6 + dev
sudo apt-get install -y libxkbfile1        # QtWebEngine 运行时依赖
hosts/python/.venv/bin/python hosts/python/tests/run_web_tests.py
```

7.1.1 这一档修 Vite 插件与 CLI 的自动生成死循环：`unittest` **25 / 25**（新增「未变文件不重写」回归用例），`mypy --strict`（38 文件）通过，`npx tsc --noEmit` 与 `npm run build` 通过（dist 指纹 3.1.1）；在 `pywebview-vanilla` 模板删除生成物后启动 Vite 实测只写入一次（修复前 8 秒触发 30 次写入），`npm run types:check` 通过。

7.1.0 这一档新增 `axon-gui types` 的 Rust / Go 控制器提取与多语言客户端生成：本机 `unittest` **24 / 24**（含 `test_typecodegen.py` 与新增 `test_typecodegen_langs.py`），`mypy --strict`（38 文件）、`tools/typecheck_hosts.py`、`pyright` 0 错误，`npx tsc --noEmit` 与 `npm run build` 通过（dist 指纹 3.1.0）；临时 Tauri / MyGo 模板里的空客户端与含前端控制器的客户端分别通过 `cargo check --offline` 与 `go build`；文档站中英「类型生成」页同步重写。

当前结果：**76 / 76 通过，失败 0**（本机 Linux、`axon-gui` 7.0.0，`2026-12-22`；同一批次多窗口 **42 / 42**、崩溃与断线 20 / 20、`axon://` 媒体 11 / 11、caps 契约 4 / 4、pywebview 宿主 18 / 18 与 pywebview 验证台 74 / 74（2 条 Qt 专属的 `py/magic_gui*` 不适用）、pywebview 冒烟 15 / 15、Tauri 宿主验证台 **53 / 53 零跳过**、Rust 宿主单测 **8 / 8**（`assets` / `cross` / `events` / `store` / `runtime`）、MyGo 验证台 **53 / 53 零跳过**、Go 内核单测 **3 / 3**、MyGo 宿主单测 **2 / 2**、MyGo 三套模板（`mygo-vue` / `mygo-react` / `mygo-angular`）在 Linux xvfb 下均 `VERIFY PASS add=true`（Go 模块按 `sdk/go/v0.3.0` / `hosts/go/mygo/v0.1.0` 解析）；`axon-shell` 壳自检 Qt 24 条（1 条平台 SKIP）、pywebview 29 / 29）。7.0.0 这一档把 Python 分发根从 `core-py` 迁到 `hosts/python`，Qt 入口 `AxonGUI` / `AxonGUIOptions` / `AxonMagicGUI` 改从 `axon.hosts.pyside6` 导入、顶层 `axon` 不再导出（破坏性变更，见 pitfalls）；文档站 `scripts/verify_docs.py` 在 7.0.0 + 新布局下 **13 页 / 36 个示例全部通过**（`verify_report.json` failures=0），`scripts/verify_offline.py` 全部通过。6.0.20 这一档不新增前端断言：`axon-gui` 基础包不再依赖 PySide6（`[qt]` / `[webview]` extras），`axon-gui init` 生成的工程请求对应 extra 并带 `axon.hosts`；无 Qt wheel 导入检查通过，`unittest` 增至 16 条（新增 `test_cli_packaging` 2 条）。6.0.19 这一档新增 MyGo（Go）宿主（`hosts/go/mygo`，Go 1.27+）与 Go 内核（`sdk/go` 的 `Host`）：Linux xvfb 真窗口冒烟 `SMOKE PASS`，MyGo 验证台与 Tauri 共用同一份 53 条断言（`window/screens`、`window/state_geometry`、`load/last_load`、`load/last_load_failed` 等）零跳过；Windows WebView2 与 macOS WKWebView 由 CI 的 `go-host-windows` / `go-host-macos` 作业跑冒烟，`AXON_VERIFY_JS` 用 `verify_once.js` 回归同一文档只跑一次。6.0.16 这一档断言计数不变，Rust 宿主新增服务 API `axon_tauri_host::{runtime, store, events, assets}`（开/关窗口、跨窗口调用与广播、事件、Store、资产）与 2 条单测。6.0.17 这一档断言计数不变，修 Windows 上 Tauri 客户端验收脚本同一文档只启动一个循环（`window.__AXON_VERIFY_STARTED` 守卫 + `setup` 不再对已在目标地址的窗口 `navigate`），`assets::token_from_url` 认 wry 还原后的 `axon://localhost/asset/…`，Rust 宿主单测从 2 条增到 4 条（`assets`）。6.0.18 这一档把未就绪窗口的跨窗口行为在三宿主上统一为立即失败（`AxonWindowNotReadyError`，`WINDOW_NOT_READY`）：多窗口套件加 5 条（`not-ready/py-call`、`not-ready/py-emit-to`、`not-ready/js-call`、`not-ready/js-broadcast`、`not-ready/js-emit-skip`，37→42），Rust 宿主单测从 4 条增到 8 条（`cross` 3 条、`runtime` 1 条），`unittest` 14 条（含 `test_window_not_ready.py` 4 条）通过；pywebview 宿主分派 18 条不变（同一个 `cross_window_call_and_broadcast` 里补未就绪断言，并把广播结果键从 `webName` 改为 `web`）。6.0.15 这一档前端断言计数不变，pywebview 宿主分派从 15 条增到 18 条、新增 `AxonShell/tests/verify_pywebview.py` 29 条（pywebview 宿主 `window_control` 24 种操作、`window_state` 11 字段同形、`windowState` / `windowCloseRequested` 事件，没实现的 `window.drag` / `window.menu` / `tray` 仍不声明）。6.0.14 这一档断言计数不变（`window/state_geometry` 改断言 `alwaysOnTop` / `resizable` 等 11 个字段、Tauri 期望集去掉 `window.state`；caps 契约与宿主冒烟加断言 `tray` 不在 Python 宿主 caps 里；`window_state` 三宿主同形）。6.0.13 这一档 Tauri 宿主验证台加 4 条（`window/screens`、`window/state_geometry`、`load/last_load`、`load/last_load_failed`），Python 宿主与前端断言计数不变。6.0.12 这一档在多窗口套件加 5 条（Qt 壳原语：无边框窗口、拖动区、原生菜单事件、关闭守卫与放行）并给宿主冒烟加 2 条，其余计数不变。6.0.7 这一档没有改断言（只改了宿主适配的目录），少掉的两条多窗口断言是被裁剪的 `set_drag_regions`（5.8.17 起不再声明）。5.8.8 新增的 7 条是进程外控制器（`remote/*`）；比 49 条那档多的 14 条是编解码对齐、它补的两个真 bug、两把防漂的锁、一条盯协议形状的矩阵，以及 5.8.7 新增的两条协议版本断言（见下面「编解码对齐与协议形状」一节）；5.8.6 这一批多出 2 条（未知方法/未知属性，盯 reject 文案）与多窗口的 3 条（盯「加载失败要看得见」）。下面第一张表是 37 条时的历史快照，Windows 真机读数也停在那一档（见下节）。

## JavaScript → Python

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `js2py/call` | ✅ | `await Axon.TestController.add([2,3])` 返回 `5` |
| `js2py/kwargs` | ✅ | `(args, kwargs)` 两个参数位：kwargs 作为最后一个对象参数传给方法 |
| `js2py/async` | ✅ | Python `async def` 走独立事件循环，JS 端正常 await |
| `js2py/timeout` | ✅ | 超时后被 reject，错误文本 `Timeout Error, py not return in Nms` |
| `js2py/error` | ✅ | Python 抛异常 → JS Promise reject，带原始 `ValueError: ...` 文本 |
| `js2py/getVar` | ✅ | `await Axon.TestController.counter` 读属性 |
| `js2py/setVar` | ✅ | `Axon.TestController.counter = 42` 写属性，Python 侧读到 42 |

## Python → JavaScript

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `py2js/call` | ✅ | `Axon(web).JSBridge.echo("hi")` 返回 Future |
| `py2js/async_call` | ✅ | JS `async` 方法返回的 Promise 被正确 resolve |
| `py2js/getVar` | ✅ | `Axon(web).JSBridge.value.get(1)` 读 JS 属性 |
| `py2js/setVar` | ✅ | `Axon(web).JSBridge.value = 99` 写 JS 属性 |
| `py2js/error` | ✅ | JS 抛错 → Python 端 Future 抛 `JSRuntimeError` |
| `py2js/kwargs` | ✅ | Python 侧 kwargs 以尾部对象参数传到 JS |
| `js2py/unknown_method` | ✅ | 未知方法 → `AxonRemoteError`/`REMOTE`；`message` 只有一行 `RuntimeError: Property ... not found`，完整 traceback 在 `detail` |
| `js2py/unknown_property` | ✅ | 未知属性同上（走 `type=get` 的拒绝路径） |

## 进程外控制器（5.8.8）

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `remote/call` | ✅ | `await Axon.Echo.add(2, 3)` 返回 `5`，控制器在另一个进程里 |
| `remote/async` | ✅ | Node 控制器的 `async` 返回值正常 resolve |
| `remote/slow` | ✅ | 50ms 的异步操作不阻塞 Qt 主线程 |
| `remote/getVar` | ✅ | `await Axon.Echo.total` 读远端属性 |
| `remote/setVar` | ✅ | `Axon.Echo.total = 9` 写远端属性 |
| `remote/setVar_visible` | ✅ | 写后用**远端方法** `get_total()` 确认（本地影子属性骗不过这条） |
| `remote/error` | ✅ | 远端异常 → `AxonRemoteError`/`REMOTE`，`message` 含 `remote-boom` |

同一组断言把控制器换成 Node 或 Go 进程各跑一遍：`AXON_REMOTE_ECHO=node` /
`AXON_REMOTE_ECHO=go python hosts/python/tests/run_web_tests.py`（两次都是 72 / 72，证明前端代码零改动）。
一个进程可以挂多个控制器：`AXON_REMOTE_MULTI=node`（或 `go`）时验证台 74 / 74，多出
`remote/multi_call`、`remote/multi_sibling` 两条。
Node、Go、C#、Rust 四个 SDK 共用不依赖 Qt 的一致性套件 `sdk/node/conformance.mjs`：单控制器各 22 / 22、
多控制器各 27 / 27（Go 用 `go -C sdk/go run ./echo` 并设 `AXON_CONFORMANCE_PROFILE=go`）。套件当前单控制器 22 条、多控制器 27 条（5.8.13 时为 21 / 25，本轮新增两条：不带 `controller` 字段时单控制器默认路由、多控制器必须显式指定）；比 5.8.11 多六条：未知属性、给方法名赋值、1 MiB 大负载往返、`kwargs`（Node 与 C# 可用、Go 明确拒绝）——四个 SDK 各跑一遍 27 / 27（C# 与 Rust 各自用上面的命令 + 对应 profile）。5.8.13 另加两条：协议级错误的 `type` 必须是 `AxonInvokeError`（三种语言一致）、`set` 响应显式 `value: null`。
控制器 SDK 是独立 npm 包 `axon-controller`（`axon-gui` 不导出它）；5.8.16 起四门语言的单控制器默认路由与 hello 形状一致：不带 `controller` 字段时都落到进程内唯一的控制器，多控制器时必须显式指定。
入口 `serve(a, b)` 与 Go 的 `axon.Serve(&A{}, &B{})` 同名同义，`axon.Run` 是旧入口名，保留为别名。
编译后的 Go 二进制、以及 Node 用 SEA 打的单文件（`sdk/node/build-sea.mjs`，约 121 MB）跑同一套断言：
`go build -o /tmp/axon-echo ./echo` 后 `AXON_CONFORMANCE_PROFILE=go npx axon-conformance /tmp/axon-echo`
→ `共 22 条, 失败 0 条`；`npx axon-conformance ./dist/sea/echo` 同样 22 / 0。

注意：Python 调 JS **方法**的返回值从 5.8.4 起也走压缩（前端按后端报来的 `supports_codec_ret` 决定是否压），大返回值不再降级成明文过桥；`codec/js2py_return_intact` 守着「压了也要完整」。

## Store / Event

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `store/js2py` | ✅ | JS 写 `prop().set()` → Python `prop().get()` 读到 |
| `store/py2js` | ✅ | Python 写 `prop().set()` / `store.x = v` → JS `prop().get()` 读到 |
| `event/py2js` | ✅ | Python `dispatch_js_event` → JS `AxonEvent` 监听器收到 |
| `event/js2py` | ✅ | JS `dispatchPYEvent` → Python `AxonEvent` 监听器收到 |
| `event/loadFinished` | ✅ | 页面加载完成事件恰好派发一次（`count=1`），不丢不重 |

## 编解码对齐与协议形状（12 条）

`AxonCodec.ts` 与 `AxonCodec.py` 是两份独立实现，靠握手开关 `_js_codec` 对齐：超过
256 KiB 且压缩比达到 0.9 的值会压成 `{"__axon_gz": ...}`；键名刚好撞上这个标记时，
两侧都必须再包一层 `{"__axon_esc": ...}` 才传。前 7 条做过变异验证——去掉任一侧的
`__axon_esc` 包装，对应那条就会红，其余保持绿；另两条防的是另一类漂移：两份实现各自写死的
常量（阈值、压缩比、两个标记键）只改一边时，行为断言会照过，所以直接比源码，另一条检查
验证台跑的 `axon-gui` 是否就是这一份源码（venv 停在旧 editable 安装时，测的是旧代码）。
最后两条盯的是「读属性」这条回程：它此前从不压缩、而且属性值恰好是单键
`{"__axon_gz": ...}` 时会被前端真的 gunzip（5.8.5 修）；去掉修复即红。

最后一条 `protocol/type_matrix` 防的是另一类：**加了一条返回路径却没人给它加断言**（5.8.5 的 `get`
就是这么漏的）。它从 `AxonJSCall.ts` 读 `JSCallType` 的成员，要求每个成员都声明「是否产出
返回值 + 由哪条断言覆盖往返」，源码多一个 type、映射表里的断言名被删或改名，都会红。

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `codec/handshake_on` | ✅ | 握手后宿主 `_js_codec` 为 `True` |
| `codec/escape_py2js` | ✅ | Python 返回值里撞名 `__axon_gz` 的桶不会被 JS 误解压 |
| `codec/escape_js2py` | ✅ | JS 传参里撞名的桶不会被 Python 误解压（按收到的类型判） |
| `codec/js2py_return_intact` | ✅ | JS 方法的大返回值原样到达 |
| `codec/guard_handshake` | ✅ | 握手关闭时原样返回，不压 |
| `codec/threshold_and_ratio` | ✅ | 阈值以下不压；压不动时原样 |
| `codec/py2js_large_arg` | ✅ | Python 传 2MB 参数，JS 侧收到的是字符串（5.8.4 修；此前会收到压缩块） |
| `codec/const_parity` | ✅ | `AxonCodec.ts` 与 `AxonCodec.py` 的阈值 / 压缩比 / 两个标记键逐条相同（读源码比） |
| `env/installed_matches_source` | ✅ | 跑断言的 `axon-gui` 版本 = `hosts/python/pyproject.toml` 的版本 |
| `codec/getvar_big_prop` | ✅ | 读属性（`type=get`）的 300KB 大值必须完整到达 JS |
| `codec/getvar_escaped_prop` | ✅ | 读属性返回撞名桶时，JS 侧必须仍是对象（不能被真 gunzip 成字符串） |
| `protocol/type_matrix` | ✅ | `JSCallType` 的每个成员都必须声明「是否产出返回值 + 由哪条断言覆盖往返」；源码多一个 type 就红 |
| `protocol/version_parity` | ✅ | `AxonEnv.PROTOCOL_VERSION` 与 `AxonCodec.ts` 的 `PROTOCOL_VERSION` 必须同值（读源码比） |
| `protocol/mixed_handshake` | ✅ | 把后端伪装成「读不到协议版本」，前端必须关压缩且不补发 `codec(true)`；恢复后重新开启 |

## Python 端语法糖

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `py/sugar_no_recursion` | ✅ | `Axon("w1").Ctl` 不再 `RecursionError` |
| `py/getVar_sync` | ✅ | `prop.get(timeout)` 同步读 |
| `py/call_sync` | ✅ | `prop.call(...).result()` 同步调 |
| `py/await_property` | ✅ | `await Axon(w).Ctl.prop` 可用 |
| `py/await_call` | ✅ | `await Axon(w).Ctl.func()` 可用 |
| `py/web_not_found` | ✅ | 不存在的 web → `RuntimeError: web 'x' not found` |
| `py/multi_web_decorator` | ✅ | `@AxonController(["a","b"])` 两个窗口都能取到 |
| `py/magic_gui_main_thread` | ✅ | `AxonMagicGUI.run()` 真的跑在 Qt 主线程 |
| `py/store_set` | ✅ | `store.foo = v` 同步到 JS |
| `py/shared_store_web_names` | ✅ | `AxonStore.shared.web_names` 可读且为 list |
| `py/broadcast` | ✅ | `Axon.broadcast.*` 向所有窗口广播 |
| `py/store_prop_api` | ✅ | `prop().get()/set()/value` 一致 |
| `py/store_set_visible_in_js` | ✅ | Python 写 `k3='x'`、`bridgeValue=99`，JS 侧可见 |

## 文档站自身的可交互验证

手册里每个「运行示例」按钮都由脚本真点过一遍，而不是靠人工看截图：

```bash
hosts/python/.venv/bin/python scripts/verify_docs.py       # 真实 AxonGUI 窗口, 逐个点按钮
hosts/python/.venv/bin/python scripts/verify_offline.py    # 不挂通道的 QWebEngineView, 验证纯说明书形态
```

`scripts/verify_docs.py` 会加载构建产物、等前端握手成功、依次点击示例页上的全部卡片，
再把页面上渲染出来的消息流（JS → PY / PY → JS / 事件）读回来判定。
覆盖 7 个中文示例页 + 2 个英文示例页（`/en/examples/call`、`/en/examples/event`，同一批示例 id
在英文站上也要能跑）。最近一次结果：

| 页面 | 示例 | 观测到的消息流 | 结论 |
| --- | --- | --- | --- |
| `examples/call` | `call` | info → js2py → js2py | Python 返回 5 |
| `examples/call` | `kwargs` | info → js2py → js2py | `{"hint":"...","label":"hi","sum":3}` |
| `examples/call` | `async` | info → js2py → js2py | `async:hi（等了 300ms）` |
| `examples/call` | `timeout` | info → js2py → error | JS 侧 300ms 后放弃，Python 仍在跑 |
| `examples/call` | `error` | info → js2py → error | Python 异常回到 JS |
| `examples/property` | `property` | info → js2py ×2 → info → js2py ×2 | 0 → 写 42 → 读到 42 |
| `examples/py-to-js` | `pyToJs` | info → js2py → py2js → js2py | JS 收到 `{hello: "from python"}` |
| `examples/py-to-js` | `pyToJsProperty` | info → js2py ×6 | `DocsJS.value` 7 → 写 99 → 99 |
| `examples/event` | `eventPyToJs` | info → js2py → event → js2py | JS 收到 `["hello from python"]` |
| `examples/event` | `eventJsToPy` | info → js2py ×4 | Python 收到 `[[1,2,3]]` |
| `examples/event` | `stream` | info → js2py → event ×4 → js2py | 4 条进度事件 + 最终 `{done: 4}` |
| `examples/store` | `store` | info → js2py ×5 → py2js | JS 写 Python 读、Python 写 JS 读 |
| `examples/magicgui` | `magicgui` | info → js2py → js2py | 确实在 Qt 主线程 |
| `examples/broadcast` | `broadcast` | info → js2py → py2js → js2py | 1 个窗口收到广播 |

英文站用同一套组件（`theme/i18n.ts` 按当前路径与页面 `lang` 选文案），所以中英两种语言下的
按钮、状态条、消息流标题都要一起验；`verify_offline.py` 默认同时检查 `/examples/call` 与
`/en/examples/call`。

纯文档模式（`verify_offline.py`）的六项检查：`connected === false`、页面上 `.try-it` 与
`.try-it__run` 数量都为 0（**交互区整块不渲染，连"点一下试试"这种标题也不留**）、
`.axon-status` 数量为 0、正文不含「需要 Python 后端 / 纯文档模式」这类字样、示例代码可读、
标题正常渲染。

设计取舍：每页原来有一个 `## 点一下试试` 大节，网页形态下只剩一个空标题。现在普通示例页把这一节去掉，
示例卡片（`.try-it`）直接贴在对应代码块下面 —— 客户端里是"代码 + ▶ 运行这段示例"，
网页里只有代码，两种形态都读得顺。跨窗口页的「点一下试试」整节与 `<CrossInbox>` 用 `<AppOnly>` 包住：
只有客户端形态才渲染，网页形态连标题、说明文字和提纲条目都不出现；下载引导条标题也不再写「点一下试试」。

> 两个脚本都会自己起静态服务（`docs/server.py` 处理 VitePress 的 cleanUrls），
> 用完即走，不占端口。

## 跨窗口交互验证（18 条）

`hosts/python/tests/run_multi_window_tests.py` 开两个真窗口（`web_name` = `A`、`B`，同一页 `web/multi.html`），
用真 Qt WebEngine 跑完下列断言，结果写 `hosts/python/tests/last_multi_window_report.json`：

| 断言 | 验的是什么 |
| --- | --- |
| `boot/A`、`boot/B` | 两个窗口都连上了 |
| `windows/from-js` | A 里 `AxonCross.windows()` 能看到 `["A","B"]` |
| `call/a-to-b`、`call/b-to-a` | 双向调用，摊开传参 |
| `call/a-to-b-kwargs` | 带 kwargs + 超时的显式调用 |
| `broadcast/from-js` | 广播给所有窗口，各自返回自己的名字 |
| `emit/all/settles`、`emit/all/A`、`emit/all/B` | 事件发到所有窗口（含自己） |
| `emit/to-one` | 事件只发一个窗口 |
| `nested/a-b-a` | A → B → A 回头调不互相卡死 |
| `error/propagates` | 目标窗口抛的异常能传回调用方 |
| `py/broadcast` | Python 侧广播到所有窗口 |
| `store/shared-cross-window` | A 写共享 Store，B 读得到 |
| `call/timeout` | 目标窗口慢时按 timeout 放弃 |
| `lifecycle/closed-removed` | 关掉 B 之后窗口表里只剩 A |
| `lifecycle/call-closed` | 对已关窗口调用立刻报 `web 'B' not found` |

## 语法糖简化后的追加验证（5 条）

`hosts/python/tests/run_web_tests.py` 从 32 条扩到 **37 条**，新增的 5 条专测这一轮简化：

| 断言 | 内容 | 结果 |
| --- | --- | --- |
| `js2py/call_spread` | 摊开写法 `await Axon.TestController.add(1, 2)` 等价于 `add([1, 2])` | ✅ |
| `js2py/call_spread_kwargs` | 打包写法 `with_kwargs([1], { b: 2 })` 仍可用 | ✅ |
| `store/js2py_shortcut` | `store.set("k4", "via-set")` 写进 Python 侧 | ✅ |
| `store/js2py_get` | `store.get("k")` 直接读值（与 Python 同名同义） | ✅ |
| `py/store_get_set_shortcut` | Python 侧 `store.set("k6", …)` / `store.get("k6")` | ✅ |

两端的对端写入方法统一叫 `setFromPeer`（JS `AxonStore.setFromPeer(prop, value)`、Python `store.prop("k").setFromPeer(v)`），
不再有 `PYSet` / `JSSet` 两个名字；Python 侧 `AxonCall` 由「四个 staticmethod 的类」变成
`SimpleNamespace(call=call, setVar=setVar, getVar=getVar, broadcast=broadcast)`，四个函数只有一份实现。

## `axon-gui init` 生成的项目（脚手架端到端）

```bash
uv run axon-gui init demo                # 模板 + core-js(含 dist) + Python 运行时全部 vendor 进来
cd demo && uv sync
cd web && npm install && npm run build    # vue-tsc + vite 均通过
cd ../.. && python main.py
```

一次实跑记录（offscreen 真窗口，脚本点按钮）：

- 页面加载完成：`_page_loaded = True`、前端握手 `_js_ready = True`
- 点「调用 Python」按钮后 Python 侧收到
  `onCall('js-to-py-arg1', 'js-to-py-arg2', kwargs={'jskwargs': 'jskwargs'})`
  —— 说明三种传参（位置参数、`**kwargs`）穿过模板、通道、控制器都正常
- 生成项目里 `vendor/axon-core/dist` 是自包含的（`promise-retry` / `uuid` / `qwebchannel` 已打进产物），
  所以 `file:` 或 vendor 引用都不需要消费方再装这几个包

## 窗口生命周期与诊断

5.8.6 起「加载失败」不再被当成「加载成功」，多窗口这一档因此多了 3 条断言。它们开一个指向不存在页面的窗口，核对三件事（去掉修复后后两条即红）：

| 断言 | 结果 | 说明 |
| --- | --- | --- |
| `load/failure-recorded` | ✅ | `last_load = {"ok": False, "url": "...page.html"}` |
| `load/failure-not-ready` | ✅ | 失败时 `_page_loaded` 仍为 `False`、`render_crashed` 为 `False`（不是崩溃） |
| `load/failure-event` | ✅ | Python 侧收到 `loadFailed`，载荷含 `webName` |

对应的排障口径写在指南页「窗口白屏、崩溃与加载失败怎么查」：`last_load` 答「页面本身到了没」、`last_crash` 答「哪个窗口的渲染进程退了」、`loadFinished` 答「页面和通道都好了没」。

## Windows 10 IoT 企业版 LTSC（真机实测）

同一套验证台在 Windows guest 里跑过一遍（Docker + QEMU/KVM 里的 Windows 10 IoT 企业版 LTSC build 19044，
`C:\axon-test`，Python 3.12.10 + PySide6 6.11.1 的 win_amd64 wheel，全程离线、用户级安装）：

| 项目 | 值 |
| --- | --- |
| OS / build | Microsoft Windows 10 IoT 企业版 LTSC 10.0.19044.0 |
| Python | 3.12.10（`InstallAllUsers=0`，装到 `%LOCALAPPDATA%\Programs\Python\Python312`） |
| PySide6 | 6.11.1（`pyside6` / `PySide6_Essentials` / `PySide6_Addons` / `shiboken6`，`pip --no-index --find-links` 从本地 wheel 装） |
| 结论 | **37 / 37 通过，失败 0**，harness 退出码 0（当时验证台 37 条；现在是 61 条，Windows 真机尚未在新档上复跑） |
| 原始日志 | `verify/windows/axon-win-log.txt` |

Windows 上没有 esbuild，所以用 `python run_web_tests.py --no-build` 复用已构建好的
`hosts/python/tests/web/axon.bundle.js`；除此之外与本机跑法完全一致。

## 文档站改版后的复查（2026-11-23）

文档站按「一个第一次接触这个项目的人能照着抄」的标准重写后，重新跑了一遍全部验证：

```bash
cd web && npm run docs:build                    # build complete in ~2.2s
cd ../.. && hosts/python/.venv/bin/python scripts/verify_docs.py     # 22 个可点示例（含 2 个英文页）
hosts/python/.venv/bin/python scripts/verify_offline.py              # 纯网页形态 6 项
hosts/python/.venv/bin/python scripts/main.py --smoke                # 客户端自检
```

| 检查 | 结果 |
| --- | --- |
| 可交互示例（真实窗口里点按钮，看消息流；7 中文页 + 2 英文页） | **22 / 22** 通过，每条都带结论行 |
| 纯网页形态（不挂 QWebChannel，中英各一页） | **12 / 12** 通过 |
| 打包客户端自检 | `connected=True flow=2 summary='✓ Python 返回 5'`，PASS |
| 接口断言（另一套，与本轮无关） | 37 / 37 |

14 个示例覆盖：`call` / `kwargs` / `async` / `timeout` / `error`（调用 Python）、
`property`（读写属性）、`pyToJs` / `pyToJsProperty`（Python 调 JS）、
`eventPyToJs` / `eventJsToPy` / `stream`（事件与流式进度）、`store`（跨端 Store）、
`magicgui`（魔法窗口)/`broadcast`（广播）—— 两个页面, 两件事。

纯网页形态的 6 项断言改成「和普通文档站一样」的标准：没有运行按钮、没有连接状态条、
正文不出现「需要 Python 后端 / 纯文档模式」、示例代码照样可读、标题正常渲染。

## PyPI 安装（2026-11-24，Trusted Publishing 首次发布）

从 PyPI 走真实用户路径装了一遍，不碰本仓库、不碰 Release wheel：

```bash
uv venv /tmp/pypi-check --python 3.12
uv pip install --python /tmp/pypi-check/bin/python --index-url https://pypi.org/simple "axon-gui==5.3.4"
# + pyside6 6.12.0 / pyside6-essentials / pyside6-webengine / shiboken6

/tmp/pypi-check/bin/python -c "import axon, importlib.metadata as m; print(m.version('axon-gui'))"   # 5.3.4
/tmp/pypi-check/bin/axon-gui --help          # 入口脚本可用
/tmp/pypi-check/bin/axon-gui init pypi-demo  # 取 tag v5.3.4 的模板 + vendor(axon-py, axon-core/dist)
```

结果：`https://pypi.org/pypi/axon-gui/json` 返回 200（`axon_gui-5.3.4-py3-none-any.whl` + sdist），
生成的项目结构完整（`vendor/axon-py`、`vendor/axon-core/dist/{axon.js,axon.umd.cjs,build-info.json,index.d.ts}`），
`pyproject.toml` 的 `[tool.uv.sources] axon-gui = { path = "vendor/axon-py" }` 正确。
发布本身走 `.github/workflows/publish-pypi.yml` 的 OIDC（runner 45401191484，`发布` 步骤 success），仓库里没有任何长期 token。

## 装成包之后再 init（真正的用户路径）

前面几节都是"在仓库里"跑 `axon-gui init`。真正用户走的是 `pip install` 之后那条路，单独验过：

```bash
# 干净 venv，不在仓库里
cd /tmp/cli_fb && axon-gui init fbdemo
# -> 自动 vendor: vendor/axon-py/axon、vendor/axon-core/{lib,dist}
# -> web/package.json 的依赖改成 file:../../vendor/axon-core

cd fbdemo && uv sync                                  # 装 PySide6
cd web && npm install && npm run build         # vue-tsc + vite 通过, index-*.js 81.06 kB
cd ../.. && python main.py                             # offscreen 真窗口点按钮
```

实测输出：Python 侧打印 `-----JSCallPYController-onCall- count 1-----`，页面显示
`value from py : call count 1` —— 模板 / 通道 / 控制器三段都通。

`core-js/dist` 现在跟着仓库走（`axon-gui init` 从 GitHub 归档里直接取），CI 里有一条
`npm run build && git diff --exit-code -- dist` 防止有人改了 `lib/` 忘了重新构建。
万一归档里没有 `dist`（老 tag 或本地刚清过），CLI 会退回从 npm 取同版本的预构建产物。

## 异步写法（await / .result）实测

文档样例统一成 `await`（JS）与「`async def` 用 `await`、普通 `def` 用 `.result(超时)`」（Python），
两种写法都跑过：

| 用例 | 结果 | 说明 |
| --- | --- | --- |
| 普通页面 `(async () => { const s = await AxonInit(); })()` | ✅ | `s.connected === true`（在真窗口里读回 `window.__conn`) |
| 点击回调里 `await Axon.Greeter.greet("Axon")` | ✅ | 页面显示 `你好, Axon!` |
| `async def` 控制器方法里 `await Axon(web).JSBridge.asyncEcho(...)` | ✅ | 验证台 `py/await_call` |
| 普通 `def` 里 `.result(5)` | ✅ | 验证台 `py/call_sync` / `py/getVar_sync` |
| `async def` 里 `await Axon(web).JSBridge.value`（读属性） | ✅ | 验证台 `py/await_property` |

## 打包客户端的真机验证（Windows 10 IoT LTSC，1280×800 虚拟机）

在 Windows 虚拟机上跑解压后的 `AxonDocs/AxonDocs.exe`（v5.3.4 的目录形态），实测数字：

| 检查项 | 实测 |
| --- | --- |
| 解压 208 MB 的 zip | 19.9 s（一次性） |
| 从双击到内置静态服务可用 | **807 ms** |
| `GET /` 响应 | 200，21,134 字节 |
| 从双击到窗口出现（标题 `Axon 文档 · 可交互示例`） | 831 ms |
| 窗口尺寸（桌面 1280×800，可用区 1280×760） | 1219×753，位于 (30,23)，完整可见并居中 |
| 进程占用 | 149 MB |
| 页面渲染 + 通道 | 首页完整；状态栏「已连接 Python 后端 · 通道对象: AxonEnv, AxonJSCallHandler, AxonPYCall」 |
| 点「运行这段示例」 | 消息流 2 条：`JS → PY Axon.DemoController.add(2, 3)`（含 kwargs/type 载荷）→ `JS → PY 结果回到 JS: 5`（12 ms），结论「✓ Python 返回 5」 |
| exe 图标 | 标题栏与任务栏都是统一的 A 标记 |

同一台机器上复现并修掉了「白屏 + `ERR_EMPTY_RESPONSE`」：windowed 打包后 `sys.stderr` 为
`None`，静态服务的 `log_message()` 一写就抛异常，每个请求都被断连。详见
[踩坑](/notes/pitfalls#打包成-windowed-exe-后页面一片空白-err-empty-response)。

早期 v5.3.3 的单文件形态在同一台机器上的表现：冷启动明显更慢（每次启动解压 200+ MB），
窗口按 1280×840 写死导致超出屏幕。这两点都在 v5.3.4 里改掉了。

## 二进制走 `axon://`（5.4.4）

| 断言 | 结果 |
| --- | --- |
| `<img src="axon://asset/…">` | 32×16 PNG 正确渲染 |
| `fetch(url).arrayBuffer()` | 1,000,000 字节，3 ms |
| `from_file()` + `fetch().text()` | 读回 `hello from disk`（QFile 惰性读取） |
| `release()` 后再取 | `count` 3→2，HTTP 404 |
| 文档站示例页（`examples/assets`） | 2.0 MB，83 ms（客户端形态） |

跑法：`hosts/python/tests/run_web_tests.py`（46 条，含 4 条 asset 断言）、`docs/scripts/verify_docs.py`。

## 客户端下载引导（只在网页形态出现）

| 断言 | 结果 |
| --- | --- |
| 纯网页（无后端）：`.axon-download` 出现 | 1 条，含 2 个链接 |
| 链接指向 `releases/latest/download/AxonDocs-{windows-x64.zip,linux-x64.tar.gz}` | ✓ |
| 客户端（连上后端）：`.axon-download` 数量 | 0 |
| 点「在网页看就行」后 | 记 localStorage，刷新不再出现 |

跑法：`scripts/verify_offline.py`（断言出现）、`scripts/verify_docs.py`（断言不出现）。

## 文档站用的写法（VitePress 2.0.0-alpha.17 + 自建小插件）

- **代码块标题**：```` ```js [app.js] ```` 会在代码块上方渲染一条文件名栏。这个版本还不支持该语法，
  由 `web/.vitepress/config.mts` 里的 `markdown.config()` 插件实现（`.axon-file`，样式在 `custom.css`）；
  在 `::: code-group` 里方括号用作标签页名字，插件不重复渲染。
- **代码组**：`: :: code-group` + 每块一个 `[标签]`，把「同一件事的几种写法」收成标签页（如 `examples/call` 的三种调用形式、`api/javascript` 的两种引入方式）。
- **行高亮**：`{行号}` 或行尾 `// [!code highlight]`；`// [!code error]` / `// [!code warning]` 只用在「这行本身是错的」。
- **容器中文标题**：`::: tip 提示` / `::: warning 警告` / `::: details 展开查看`（主题默认标签是英文，逐页写中文标题）。
- **最后更新 / 编辑此页**：`lastUpdated: true` + `themeConfig.editLink`，CI 里 `actions/checkout` 需要 `fetch-depth: 0` 才有 git 时间。

## 外链交给系统浏览器（axon-gui 5.4.1）

客户端里点 GitHub 之类的站外链接时，不再把窗口导航走，而是用系统浏览器打开；
本机地址（`127.0.0.1` / `localhost`）照常在窗口内跳转。

```
view url: http://127.0.0.1:41207/guide/quickstart      # 没被导航走
opened:   ['https://github.com/AxonGUI/Axon']           # 交给系统浏览器
PASS
```

覆盖三种情况：同标签外链、`target="_blank"` 外链（走 `createWindow`）、站内相对链接（正常跳转）。

### 跨窗口示例（独立演示页）

第二个窗口不再复用说明书页面，而是打开 `/demo/cross-window.html`（`web/public/demo/`，构建时把 `axon-gui` 的 UMD 拷到 `public/vendor/`）。

| 检查 | 结果 |
| --- | --- |
| 主窗口点「打开第二个窗口」 | `AxonGUI.windows()` = `["AxonDocs","charts"]`，第二个窗口 `isVisible()` 为真 |
| 点名调用（`AxonCross.web("charts").Peer.ping`） | 回执 `{web:"charts", echo:…, at:…}`，演示页日志多一条 |
| 广播 | 两个窗口都收到，回执逐窗口列出 |
| 事件 `demo:cross` | 两个窗口各记一条；演示页也有监听器 |
| 关闭 | `["AxonDocs"]` |
| 纯网页打开演示页 | 「纯网页模式：没有检测到 Python 后端」，四个按钮全部 disabled |

## 跨窗口「两边一起显示」（v0.3.3）

| 检查 | 结果 |
| --- | --- |
| 每个示例按钮的文案 | 显示该示例自己的标题（`▶ 调用 Python 方法`、`▶ 点名调用另一个窗口` …），旁边一行说明「点下去会发生什么」 |
| 主窗口收到 charts 的调用 | 页面上的「别的窗口调到我这里」实时多一条（`调用 · 来自 charts 的回调 · 时间`） |
| charts 窗口收到主窗口的调用 | 演示页日志多一条青色「收到」记录，并回 `{"web":"charts","echo":…}` |
| 当前窗口列表 | `CrossInbox` 每 1.5s 轮询 `AxonCross.windows()`，显示 `AxonDocs` / `charts` |
| 纯网页形态 | 独立演示页显示「纯网页模式」且四个按钮全部不可点（`verify_offline.py` 断言） |

传真的坑：把按钮 id 从 `btn-back` 改名成 `btn-call-main` 时，页面脚本里还有一处旧 id，导致
`Cannot set properties of null (setting 'disabled')` —— 页面初始化中断、按钮全灰。这类「改名后遗漏引用」
用 `grep -n "旧id"` 扫一遍再构建，比看截图快。

## 类型悬停（twoslash，v0.3.4）

| 检查 | 结果 |
| --- | --- |
| `api/javascript` 的 `AxonInit()` 片段 | 悬停 `status` → `const status: IAxonInitResult`（浮层 `opacity` 0 → 1） |
| `api/javascript` 的 `AxonCall.call<T>()` 片段 | 悬停 `sum` → `const sum: number`；悬停 `.toFixed` → `Number.toFixed(fractionDigits?: number): string` |
| `examples/store` 的 `store.get<T>()` 片段 | 悬停 `count` → `const count: number` |
| 文件名栏 | `examples/call` 3 处、`guide/quickstart` 8 处仍在 |
| 纯网页形态 | `scripts/verify_offline.py` 全过（下载引导、无后端字样、代码可读） |
| 客户端形态 | `scripts/verify_docs.py` 全部示例通过 |

### 类型悬停的覆盖（脚手架构建产物里 `twoslash-hover` 计数）

| 页面 | 可悬停 token |
| --- | --- |
| `api/javascript` | 16 |
| `examples/call` / `en` | 6 / 6 |
| `examples/property` / `en` | 6 / 6 |
| `examples/py-to-js` / `en` | 9 / 9 |
| `examples/event` / `en` | 6 / 6 |
| `examples/multi-window` / `en` | 7 / 7 |
| `examples/store` | 3 |
| `guide/type-generation` / `en` | 8 / 8 |

悬停实测（playwright，本地 + 线上各一次）：悬停前 `opacity: 0`、悬停后 `opacity: 1`；`api/javascript` 悬停 `status` → `const status: IAxonInitResult`，`guide/type-generation` 悬停 `Axon` → `{ DemoController: { add(a: number, b: number): Promise<number> } }`。全站 `twoslash-query-persisted` 为 0（没有常驻浮层）。


## Python 代码块的悬停类型

TS/JS 用 twoslash 编译真实类型；Python 没有等价的构建期工具链，所以走「静态分析 + 反射真实安装的包」：

- 生成器：`web/scripts/py_hover.py`（纯 stdlib，`npm run pyhover`）
  - 块内自定义的类/函数/带注解变量：从 `ast` 取注解与签名
  - `from axon import X`：`importlib` 反射当前安装的 `axon-gui`，用 `signature` + `get_type_hints` 出真实签名
  - 子模块（`from axon import AxonAsset` 拿到的是 module）：再解析 `AxonAsset.from_bytes` 这类属性
  - 产物：`web/.pyhover.json`，键是代码块的 sha1（改代码块要重跑 `npm run pyhover`）
- 渲染：`config.mts` 的 `pythonHoverTransformer()` 在 highlighter 的 `pre` 钩子里按「行 + 列号」把命中 token 包成 twoslash 的悬停节点，复用 `@shikijs/twoslash/style-rich.css`，所以外观与 TS 一致
- 覆盖：55 个 Python 代码块 / 243 条悬停（`api/python` 13 块 59 条、`examples/assets` 10 条、`examples/event` 6 条……）；剩下 21 个块是配置片段或只有内置函数，没有可解析的符号

验证：`docs:build` 后 `examples/assets` 里 `AxonAsset` 悬停显示 `module axon.AxonAsset`、`from_bytes` 显示
`from_bytes(data: bytes | bytearray | memoryview, name: str = 'blob', mime: str | None = None) -> str`；
浏览器实测 `opacity` 0 → 1，深色主题同样可读。

## 类型悬停：颜色与 Markdown（v0.3.7）

| 检查项 | 结果 |
| --- | --- |
| Python 悬停框里的签名着色 | `class` `rgb(215,58,73)`、`AxonGUI` `rgb(111,66,193)`、TypeWriter 参数按主题着色 |
| JS 悬停框的 JSDoc Markdown | `<strong>` / `<code>` 渲染，正文无字面 `**` 或反引号 |
| 继承来的 docstring | 已过滤（`class AxonGUI(...)` 只剩一行，不再拖 `QWebEngineView` 的签名） |
| 浮层位置 | 视口内，`scrollWidth == clientWidth`（不撑横向滚动条） |
| 深色主题 | token 色切换为 dark 变量，浮层底色 `#1b1b1f` |

## 类型悬停：`Axon` 的静态类型（v0.4.1）

| 检查项 | 结果 |
| --- | --- |
| 真实控制器的调用签名 | 悬停 `Axon.DemoController.add` → `function add(a: number, b: number): Promise<number>` |
| `Axon` 本身 | 显示由生成物推导的 facade（`Axon.DemoController.counter: number` 等），不再是 `any` |
| 结果推断 | `const sum = await Axon.DemoController.add(2, 3)` → `const sum: number` |
| 虚构控制器名 | 仍为 `any`（不在文档站控制器里，属预期） |
| 回退路径 | 没有 `web/axon.generated.d.ts` 时构建不报错，退回 `any`（与旧行为一致） |

## Python 3.12 / 3.13 / 3.14 / 3.15（5.7.3 起，5.8.2 补 3.15）

PySide6 6.12 发的是 `cp310-abi3` 轮子、元数据 `>=3.10,<3.16`，所以 3.13 / 3.14 本来就能装上；
但「能装」不等于「跑得动」，这一节是三个小版本各跑一遍真 WebEngine 的结果。

| 解释器 | 验证台 | 跨窗口 | AxonShell 自检 |
| --- | --- | --- | --- |
| 3.12.15 | 49 / 49 | 18 / 18 | PASS |
| 3.13.18 | 49 / 49 | 18 / 18 | PASS |
| 3.14.10 | 49 / 49 | 18 / 18 | PASS |
| 3.15.2 | 49 / 49 | 18 / 18 | PASS |

复现：

```bash
uv venv /tmp/py313 --python 3.13
uv pip install --python /tmp/py313/bin/python -e hosts/python
QT_QPA_PLATFORM=offscreen /tmp/py313/bin/python hosts/python/tests/run_web_tests.py
```

3.15 上另外跑了崩溃恢复 20/20 与 media/Range 11/11（同 5.8.0 / 5.8.1 的那两套）。

CI 的 `interface` 任务现在跑 3.12 / 3.13 / 3.14 / 3.15 矩阵，以后 Python 小版本升级会自己暴露问题。
`requires-python` 写的是 `>=3.12,<3.16`：上界跟着 PySide6 的实际支持面走，避免在还没有 Qt 轮子的
3.16 上装出一个 `import` 就报错的环境。

### 3.14 顺带修掉的崩溃：关窗口后 Chromium 线程检查

跑全量验证时 3.14 会 abort，3.12 / 3.13 不会：

```
Check failed: checker.CalledOnValidBrowserThread(thread_identifier).
Must be called on Chrome_UIThread; actually called on Unknown Thread.
```

原因是关掉的窗口只从窗口表里摘掉、没显式销毁，`QWebEngineView` / `QWebEnginePage` 等
Python GC；回收如果落在工作线程（控制器线程池、asyncio 线程），C++ 析构就在非 GUI 线程跑。
3.14 改了循环 GC 的触发时机，同一段代码更容易撞上。

现在关窗口时会 `deleteLater()`，并把包装对象寄存到 `_retired_windows`，等 Qt 在主线程发出
`destroyed` 再放开引用 —— 三版本复跑 68 项全过。

## 崩溃恢复与断线语义（5.8.0）

这一节不是「正常路径」的读数，是**故障路径**：验证台真的 `SIGKILL` 渲染进程、真的派发
`pagehide`、真的关窗口，每一条都在 3.12.15 与 3.14.10 上各跑一遍。

| 场景 | 期望 | 3.12 | 3.14 |
| --- | --- | --- | --- |
| kill 渲染进程 + `crash_recovery="none"` | 事件 `willReload:false`、在飞调用抛 `AxonChannelLostError`、2 秒内不重载 | 通过 | 通过 |
| kill 渲染进程 + `crash_recovery="reload"` | `willReload:true`、30 秒内 `_js_ready` 与 `_page_loaded` 恢复、重载后往返仍通 | 通过 | 通过 |
| `pagehide` | JS 在飞 Promise → `{ok:false, code:"CHANNEL_LOST"}`；通道状态 `page-unloaded` | 通过 | 通过 |
| 关窗口 | 在飞调用 → `AxonNotConnectedError`；窗口从 `AxonGUI.windows()` 摘除 | 通过 | 通过 |

共 20 条断言，两版本都是 20 / 20；既有 49 / 49 与 18 / 18 不回归。

```bash
QT_QPA_PLATFORM=offscreen hosts/python/.venv/bin/python hosts/python/tests/run_resilience_tests.py
```

CI 的 `interface` 任务已经加上这一步，3.12 / 3.13 / 3.14 矩阵都跑。

### 顺带记一条测试台陷阱

验证脚本**不能**在主线程上 `future.result(timeout)` 等回包：回包要经 Qt 主线程派发，
主线程阻塞着等就是死锁。正确写法是转事件循环 + 轮询 `done()`：

```python
def wait_future(future, timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline and not future.done():
        app.processEvents()
        time.sleep(0.01)
```

另外 `processEvents()` **不处理 `DeferredDelete`**，所以「关窗口了结在飞调用」不能挂在
`destroyed` 上等，要在 `_forget_window()` 里直接做。

## macOS（5.8.0，两个架构）

macOS 之前是零读数。现在 `macos.yml` 在 GitHub 的两台原生 runner 上真跑：

| 机器 | 系统 | 验证台 | 跨窗口 | 崩溃/断线 | 窗口可见性 |
| --- | --- | --- | --- | --- | --- |
| `macos-latest`（arm64） | macOS Tahoe 26.7.2 | 49 / 49 | 18 / 18 | 20 / 20 | 6 / 6 |
| `macos-15-intel`（x86_64） | macOS Sequoia 15.7.9 | 49 / 49 | 18 / 18 | 20 / 20 | 6 / 6 |

两台都是 Qt 6.11.1、平台插件 `cocoa`（不是 offscreen），窗口可见性验证要求
`isExposed()` 为真、窗口有真实尺寸（1100×720）并且落在某块屏上——所以这组绿不是「无头也算过」。

窗口层（`axon-shell`）在同一批机器上也跑过 `main.py --smoke`：

```
[smoke] info={'connected': True, 'drag': True, 'regions': 3, 'platform': 'darwin', ...}
[smoke] window={... 'visible': True, 'focused': True, 'resizable': True}
[smoke] PASS
```

客户端产物也补上了 macOS：`AxonDocs-macos-arm64.tar.gz`（180.6 MB）。没有签名/公证，
下载后要 `xattr -dr com.apple.quarantine AxonDocs`。

### 两个 runner 名字上的坑

`macos-13`（Intel）已经被 GitHub 退役，写进矩阵里的表现是**任务永远排队**（不报错，就是不开始）。
现役的 x86_64 标准镜像是 `macos-15-intel`，arm64 是 `macos-latest`。

## `axon://` 的分段响应 / 视频拖动进度条（5.8.1）

验证台：`hosts/python/tests/run_media_tests.py`（11 条）。它加载一个真的 `<video>`，`src` 是
`axon://asset/…/sample.webm`（4 秒、160×120、31 KB，放在 `hosts/python/tests/web/media/`），
然后既看媒体行为、也看协议字节。

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| 元数据可读 | ✅ | `duration = 4`，说明 206 / `Content-Range` 那条路通 |
| `seekable` 覆盖全段 | ✅ | `seekable.end(0) = 4`（媒体栈知道总长度） |
| 视频尺寸 | ✅ | `160 × 120` |
| 跳到 65% | ✅ | 目标 `2.6 s`，落点 `2.6 s`（不是只回到 0） |
| 跳完能继续播 | ✅ | 播放 350 ms 后 `currentTime` 前进 |
| 走了 Range 请求 | ✅ | handler 记到 `range_requests = 4` |
| `bytes=0-99` | ✅ | `206`，100 字节，首字节 `0x1A`（WebM 签名），`Content-Range: bytes 0-99/31210` |
| `bytes=1000-1099` | ✅ | `206`，切出来的首末字节与文件里那一段对得上 |
| `bytes=-50` | ✅ | `206`，`Content-Range: bytes 31160-31209/31210`，正文确实是末尾 50 字节 |
| 越界 `bytes=999999-` | ✅ | `400`、无正文、`rejected_ranges = 1`，**进程没崩** |

三个 Python 版本（3.12.15 / 3.13.18 / 3.14.10）跑同一套：11 / 11；同批次的 49 / 18 / 20 也全过。

### 这条需求最初被判断错了

一开始以为「`axon://` 拿不到请求头，所以做不了分段响应」，文档里甚至写了「视频不能拖」。
实测 `requestHeaders()` 是 `dict[QByteArray, QByteArray]`，`Range` 就在里面，**而且 Qt 自己会处理**：
把完整设备交给 `job.reply()`，它 seek 到区间起点、只读区间长度，生成 206 与 `Content-Range`。

真正要自己做的只有两件事：① 越界区间提前 `fail()`（否则 Qt `QBuffer::seek` 越界 → 进程 abort）；
② 后缀区间（`bytes=-N`）自己 `seek(start)`（否则头写末尾、正文给的是文件头）。细节见
[坑与内幕](/notes/pitfalls)。

## 宿主能力矩阵（5.8.17）

`Axon.caps` 现在只列真实实现的能力。此前它报出过 `window.frameless` / `window.tray` / `window.drag` / `devtools` 四项，
而框架里没有一条路径真正实现它们——应用按 caps 写「有就启用」，拿到的是空承诺。

| 断言 | 结果 | 怎么测的 |
| --- | --- | --- |
| Qt caps 恰好 10 项（含 `window.frameless`／`window.drag`／`window.menu`；不含 tray／devtools） | 1 / 1 | 验证台 `caps/honest`（真 QtHost） |
| pywebview 的 caps 由宿主回传（不再恒空） | 15 / 15 | CI「pywebview 宿主（真实 WebKitGTK 端到端）」冒烟页 `caps_frameless` |
| `frameless` 透传进 `create_window` | 同上 | 同上 |
| `window_state` 含几何与焦点、`screens()` 非空 | 同上 | 同上 |
| pywebview 宿主单测（含 `axon_env`、探针、capability error、`window_state` 的 None 语义） | 13 / 13 | `tests/run_pywebview_host_tests.py` |
| 加载失败可诊断（探针失败 → `loadFailed`，`last_load.ok=False`） | 见下 | `tests/run_pywebview_host_tests.py` 的 `probe_and_last_load` |
| 能力表契约（caps 词表 / 两宿主集合与文档矩阵精确相等 / 不支持的操作抛错） | 4 / 4 | `tests/run_host_caps_tests.py`，CI 类型检查 job |

同一份冒烟在 Linux（WebKitGTK）、Windows（WebView2）、macOS（WKWebView）三条 CI 作业上各跑一次；
能力矩阵见 [宿主能力矩阵](/guide/hosts)。

Tauri（Rust）宿主的开窗冒烟同样在三处各通过一次（`SMOKE PASS … win=ok`），窗口控制以 `hide`/`show` 往返为断言；
托盘在无 appindicator 的容器里自动降级，不声明 `tray`。

## Proxy 与 `await`（5.8.3）

`await Axon.<控制器>` 之前会撞上 Promise 规范化读 `then` 的坑（见 pitfalls）。5.8.3 让控制器级与根代理对 `then`/`Symbol` 返回 `undefined`，于是可以直接 `await` 控制器本身。

| 断言 | 结果 | 怎么测的 |
| --- | --- | --- |
| `await Axon.tools` 3 秒内落定 | 5 / 5 | `tools/accept_proxy_await.py`（真 QWebChannel，offscreen） |
| 落定后 `.list()` 仍调到 Python | 同上 | 同上 |
| 不再抛 `Property then …` | 同上 | 同上 |
| 属性级 `await Axon.tools.info` 仍是 NOT_FOUND | 同上 | 负对照，证明只挡了控制器级 |

回归：`accept_skeleton.py` 26 / 26（AxonOps 的 `bridge.ts` 已改成直接 `await` 控制器）。

## 模板仓库

- `templates` 仓新增 `pywebview` 模板与同名 CI 作业（ubuntu-24.04 + WebKitGTK + xvfb）：开窗 → `AxonInit()` → 调 `Axon.Greeter.greet()` → 断言回包，2026-12-12 首跑 PASS。
- 模板的 `pyproject.toml` 由框架 `axon-gui init` 的 `deps` 字段生成（`pywebview>=6.2`），不装 `axon-shell`。

## 6.0.8：模板与宿主目录归一

- 模板 id 改成「宿主-框架」：`pyside6-vue` / `pywebview-react` / `tauri-angular`…，共 10 套（含 `pywebview-vanilla`）；旧 id（`vue` / `react` / `angular`）作为别名保留，`axon-gui init -t vue` 仍然可用。
- Tauri 模板的 `src-tauri` 依赖钉 `tag = "v6.0.8"`；走 `--deps github` 时改钉分支，便于跟进未发布改动。
- 四个宿主的 caps 增 `codec`（经 `AxonEnv.caps` 读出）；`axon-gui` CLI 增 `serve-rust` 别名。
- 读数：web 76 / 76、多窗口 32 / 32、conformance 单控制器 22 / 22 与多控制器 26 / 26、parity 24 / 24。

## 6.0.9：资产可移植与 PyWebview 宿主补齐

- `AxonAsset` 支持 URL 工厂与 `read(token)`；PyWebviewHost 用本机 HTTP 临时端口提供 `/__axon_asset/<token>/<name>`。`pyside6` 与 `pywebview` 的 caps 都声明 `asset`。
- 验证台资产断言按 `caps.asset` 门控：Qt **76 / 76**、pywebview **74 / 0 / 0**（Linux 与 macOS WKWebView 各一份）。
- PyWebviewHost 补齐按类注册的控制器（`auto_register` + `controllerDict` 合并），分派找不到时回退内核注册表。
- Tauri 宿主 `AXON_VERIFY=1` 时调用页面 `window.__axonVerify()`，结论变成 `VERIFY PASS/FAIL` 与退出码；三套 tauri 模板的开窗验收走这条。
- 多窗口 32 / 0、崩溃断线 20 / 0、媒体 11 / 0、caps 契约 4 / 0、Tauri invoke 冒烟 12 / 12。

## 6.0.10：Tauri 宿主加载 Vite 应用

- Tauri 宿主的窗口统一走 Tauri 自带 asset 协议（Windows `http://tauri.localhost`，其余 `tauri://localhost`）；此前按配置里的 `axon://` 打开时 WebKitGTK 不加载 ES module 脚本，页面白屏。
- `__axonHostEnv` 在 setup 注入、并在 `on_page_load(Finished)` 再注入一次；`AXON_VERIFY` 钩子只挂在页面加载后。
- 本机（xvfb + WebKitGTK）：`tauri-vue` 模板 `AXON_VERIFY=1` → `VERIFY PASS add=true`；宿主自带冒烟 → `SMOKE PASS`。
- 其余读数不变：web 76/76、pywebview 74/0/0、multi 32/0、resilience 20/0、media 11/0。

## 6.0.11：Tauri 开窗验收标志

- Tauri 宿主在 `AXON_VERIFY=1` 时注入 `window.__AXON_VERIFY = true`（setup 与页面加载后各一次）；页面据此触发验收，不依赖打包器的 `import.meta.env`。
- `tauri-angular` 模板 `frontendDist` 修正为 `../web/dist/browser`。
- 本机（xvfb + WebKitGTK）：`tauri-vue`、`tauri-angular` 均 `VERIFY PASS add=true`。

## 6.0.12：窗口壳原语（Qt）与 axon-shell 0.5

- Qt 宿主补齐壳原语：`AxonGUIOptions.frameless`（无边框窗口）、`set_drag_regions`（Windows `WM_NCHITTEST` → `HTCAPTION`）、原生菜单 `popup_menu` / `close_menu` / `system_menu`，`window_control` 扩到 27 种操作，`window_state` 补 `alwaysOnTop` / `resizable`，`screens()` 补工作区。caps 新增 `window.frameless`、`window.drag`、`window.menu`（pywebview 仍只有 `window.frameless`）。
- 宿主事件 `windowState` / `windowCloseRequested` / `windowMenu` / `windowClosed`。
- `axon-shell` 0.5.0：`ShellWindow(host, …)` 宿主无关壳；`AxonShellWindow` 保留 Qt 兼容入口；`WindowBridge` 退出公开面（旧导入给 DeprecationWarning）。
- 读数（Linux offscreen，`axon-gui` 6.0.12，2026-12-16）：web **76 / 76**、多窗口 **37 / 37**（新增 `host/frameless-window`、`shell/drag-regions`、`shell/menu-event`、`shell/close-guard`、`shell/close-confirm`）、崩溃断线 20 / 20、媒体 11 / 11、caps 契约 4 / 4、pywebview 宿主 15 / 15；`axon-shell` `tests/verify.py` 24 条（含 `hostwindow/state`、`hostwindow/maximize`、`hostwindow/close`）。

## 6.0.13：Tauri 宿主对齐 Python 宿主

- Tauri 宿主补齐：`axon://` 资产（`AxonAsset`，内存/磁盘文件）与 Range（206 / 416）、`window.screens`（含工作区）、`window_state` 几何字段、`loadFailed` 事件与 `last_load` 记录、错误文案与 Python 宿主一致（`RuntimeError: Property … of Controller … of Web … not found`，`detail` 带 `Traceback` 首行）。
- 协议错误（`method_not_found` / `property_not_found`）在宿主分派出口翻译，Rust SDK 保持内核原文，conformance 套件不变。
- 读数（Linux xvfb，`axon-gui` 6.0.13，2026-12-16）：Tauri 宿主验证台 **53 / 53**、0 跳过（新增 `window/screens`、`window/state_geometry`、`load/last_load`、`load/last_load_failed`）；Rust SDK conformance 单控制器 22 / 22、多控制器 27 / 27。

## 6.0.14：三宿主能力矩阵对齐（caps / `window_state`）

- 删除 Tauri 的 `window.state` cap（与 `window.control` 重叠、无消费方、不在词表）；Tauri 验证台 `__axonExpectedCaps` 去 `window.state`、`forbid` 扩为 `sync` / `window.frameless` / `window.drag` / `window.menu` / `renderCrash`。
- `window_state` 三宿主同形（`visible` / `minimized` / `maximized` / `fullscreen` / `focused` / `alwaysOnTop` / `resizable` / `x` / `y` / `width` / `height`，观测不到为 `null`）：pywebview 去掉 `exists`、`on_top` → `alwaysOnTop`、补 `resizable`、未知窗口抛 `AxonNotConnectedError`；Tauri `on_top` → `alwaysOnTop`、补 `resizable`、去掉 `scale`。
- caps 词表加 `tray`（11 个）；Qt / pywebview 不声明它（caps 契约与 pywebview 宿主冒烟断言 `"tray" not in caps`），Tauri 的条件声明不变。
- 文档：`docs/design/host-protocol.md` §7 扩成三宿主能力矩阵；`spec/adding-a-host.md` 词表同步；`ui-thread-and-shell.md` 托盘 token 改 `tray`。
- 读数（本机 Linux offscreen，`axon-gui` 6.0.14，2026-12-16）：web **76 / 76**、多窗口 **37 / 37**、崩溃断线 20 / 20、媒体 11 / 11、caps 契约 4 / 4、pywebview 宿主 15 / 15；`mypy --strict` 31 个文件净；Tauri 验证台（Linux xvfb）**53 / 53**、0 跳过。

## 6.0.15：pywebview 宿主补齐窗口壳原语（S4）

- pywebview 宿主 `window_control` 从 5 种操作扩到 24 种（新增 `toggle_maximize`、`close_guard`、`confirm_close`、`always_on_top`、`set_title`、`show`、`hide`、`move_to`、`resize_to`、`move_by`、`set_bounds`、`center`、`activate`、`set_min_size`、`set_resizable`、`set_opacity`、`begin_system_move`、`system_menu`；`flash` / `skip_taskbar` / `set_max_size` 仍抛 `AxonCapabilityError`，`begin_system_move` / `system_menu` 返回 `False` 让壳走 JS 兜底）。
- `window_state` 三宿主同形：pywebview 的 `minimized` / `maximized` / `fullscreen` 由 GTK 状态读回（其他后端由事件 + 控制操作跟踪），`visible` 为可读值，`focused` 仍为 `null`；未知窗口的 `window_control` 也抛 `AxonNotConnectedError`。
- 宿主事件 `windowState`（60ms 合并）/ `windowCloseRequested` / `windowClosed`；`close_guard` / `confirm_close` 在 pywebview 上生效。
- `run_on_ui`：GTK `GLib.idle_add`、WinForms `native.BeginInvoke`，Cocoa 等无入口跨线程抛 `AxonNotConnectedError`。
- 修 pywebview 关窗挂死：等前端 api Promise settle（`window.__axonHandleReplies`）再 `window.destroy()`，closing 期间 `_push` 跳过 `evaluate_js`。
- caps 仍 6 项（`asset` / `codec` / `window.control` / `window.multi` / `window.screens` / `window.frameless`）；`window.drag` / `window.menu` / `tray` 不声明。
- 读数（本机 Linux，`axon-gui` 6.0.15，2026-12-16）：web **76 / 76**、pywebview 验证台 **74 / 74**、多窗口 **37 / 37**、崩溃断线 20 / 20、媒体 11 / 11、caps 契约 4 / 4、pywebview 宿主分派 18 / 18、pywebview 冒烟 15 / 15；`axon-shell` `tests/verify.py` Qt 24 条（1 SKIP：原生菜单仅 Windows）、`tests/verify_pywebview.py` **29 / 29**（真实 WebKitGTK + openbox）。

## 7.3.0：MCP 适配并入主包 `axon-gui[mcp]`

- 把 MCP 协议/传输/鉴权/审计从独立 `axon-gui-mcp` 包迁入 `axon.mcp`；新增 `mcp` extra（`pip install "axon-gui[mcp]"`）与 `axon-gui mcp` 入口，保留 `axon-gui-mcp` 命令。
- 读数（本机 Linux，`axon-gui` 7.3.0）：`tests/test_tools.py` 10/10、`tests/test_mcp.py` 11/11；`mypy --strict`（45 文件）、`pyright` 0 错误；`axon-gui mcp` stdio 冒烟通过。wheel 元数据含 `Provides-Extra: mcp` 且打包 `axon/mcp/*`。

## 7.2.0：控制器工具投影层与可选 MCP 适配包

- `axon.tools`：`@tool`、`ToolRegistry`、参数 Schema、超时/取消/进度、输出截断与 `ToolResult.structured`。
- 可选包 `axon-gui-mcp`：stdio / 本地 HTTP MCP 服务，Bearer 鉴权、`dangerous` 策略与 JSONL 审计；`@tool` 方法自动进入 `tools/list`。
- 读数（本机 Linux，`axon-gui` 7.2.0）：`tests/test_tools.py` 10/10、`mcp/tests/test_mcp.py` 11/11；`mypy --strict`（39 文件 + MCP 6 文件）、`pyright` 0 错误；CLI stdio 冒烟通过。
