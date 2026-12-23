# 大块数据：文件、图片、二进制

通道适合传「小、结构化、要立刻处理」的数据。反过来，**图片、PDF、视频、导出文件、几 MB 的日志**这类东西，走通道要先 base64（体积 +33%）、再塞进 JSON、两端各复制一遍。Axon 的做法是：宿主把字节登记成一个 URL，页面自己去取，数据完全不经过通道。

| | 走通道 | 走 `axon://` URL |
| --- | --- | --- |
| 1 MB 二进制 | base64 后 1.33 MB，两端各一次复制 | 原始 1 MB，Chromium 直接读 |
| 5 MB 图片 | 卡顿、内存翻倍 | 正常显示，可流式 |
| 视频 | 基本不可行 | `<video src>` 可用（拖动进度条暂不支持） |
| 前端写法 | 先 `await` 拿数据再转 blob | 直接把 URL 给 `src` / `fetch` |

## 宿主侧

<LangTabs>
<template #python>

```python [controller/Report.py]
from axon import AxonAsset, AxonController

@AxonController("MainView")
class Report:
    def chart_url(self) -> str:
        png = build_chart_png()                      # 你自己的 bytes
        return AxonAsset.from_bytes(png, name="chart.png")  # → axon://asset/<token>/chart.png

    def export_url(self) -> str:
        return AxonAsset.from_file("/tmp/report.pdf")     # 文件不进内存

    def drop(self, url: str) -> bool:
        return AxonAsset.release(url)                # 用完释放，不释放也能用到进程结束
```

Python 宿主通用。

| 函数 | 说明 |
| --- | --- |
| `AxonAsset.from_bytes(data, name="blob", mime=None)` | 一段 `bytes` → URL；`mime` 默认按文件名猜 |
| `AxonAsset.from_file(path, name=None)` | 本地文件 → URL（**不读进内存**，请求时才打开） |
| `AxonAsset.release(url)` / `clear()` / `count()` | 释放 / 全清 / 当前数量 |

只保留类方法：`AxonAsset.from_bytes(...)` / `AxonAsset.from_file(...)`（早期版本还有模块级别名，已删除）。

</template>
<template #rust>

Tauri 宿主提供 `axon_tauri_host::assets`，同样是「登记字节 → URL」，URL 也形如 `axon://asset/<token>/<文件名>`。

```rust [src-tauri/src/main.rs]
use axon_tauri_host::assets;

#[axon_controller::controller]
impl Report {
    #[axon]
    fn chart_url(&self) -> String {
        let png: Vec<u8> = build_chart_png();              // 你自己的 bytes
        assets::from_bytes(png, "chart.png")               // → axon://asset/<token>/chart.png
    }

    #[axon]
    fn export_url(&self) -> String {
        assets::from_file("/tmp/report.pdf".into())        // 文件不进内存
    }

    #[axon]
    fn drop(&self, url: String) -> bool {
        assets::release(&url)                              // 用完释放
    }
}
```

| 函数 | 说明 |
| --- | --- |
| `assets::from_bytes(data: Vec<u8>, name: &str) -> String` | 内存字节 → URL；MIME 按扩展名猜（png/jpg/svg/txt/html/js/json，其余 `application/octet-stream`） |
| `assets::from_file(path: PathBuf) -> String` | 本地文件 → URL（请求时才读） |
| `assets::release(&url) -> bool` / `assets::count() -> usize` | 释放 / 当前数量 |

Tauri 的资产表没有 TTL 与总量预算；要省内存就自己 `release`。

</template>
<template #go>

```go [main.go]
import axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"

func (r *Report) Chart_url() string {
	png := buildChartPNG()                       // 你自己的 bytes
	return axonmygo.FromBytes(png, "chart.png")  // → axon://asset/<token>/chart.png
}

func (r *Report) Export_url() string {
	return axonmygo.FromFile("/tmp/report.pdf")  // 文件不进内存
}

func (r *Report) Drop(url string) bool {
	return axonmygo.ReleaseAsset(url)            // 用完释放，不释放也能用到进程结束
}
```

| 函数 | 说明 |
| --- | --- |
| `axonmygo.FromBytes(data []byte, name string) string` | 一段字节 → URL；MIME 按文件名猜 |
| `axonmygo.FromFile(path string) string` | 本地文件 → URL（**不读进内存**，请求时才打开） |
| `axonmygo.ReleaseAsset(url string) bool` / `AssetCount() int` | 释放 / 当前数量 |

Go 宿主没有 TTL 与总量预算；要省内存就自己 `ReleaseAsset`。

</template>
</LangTabs>

URL 形如 `axon://asset/<token>/<文件名>`：token 决定内容，文件名只影响 `Content-Type` 和下载时的默认名。

<LiveDemo id="asset" />

Python 宿主生成 2 MB 二进制登记成 URL，前端 `fetch` 回来：上面这条消息流里能看到 URL、字节数和耗时——数据没有经过通道。


## JS 侧

拿到 URL 之后就是普通的 Web 写法，不用引任何 Axon 的 API：

::: code-group

```js twoslash [图片]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const url = await Axon.Report.chart_url();
document.querySelector("#chart").src = url;          // <img src="axon://asset/…">
```

```js twoslash [按字节读]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const url = await Axon.Report.export_url();
const buf = await (await fetch(url)).arrayBuffer();   // 1 MB → 几毫秒
console.log(buf.byteLength);
```

```js twoslash [下载]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const url = await Axon.Report.export_url();
const a = document.createElement("a");
a.href = url;
a.download = "report.pdf";     // 文件名以 URL 末尾为准
a.click();
```

:::

## 要注意的

::: info 什么时候释放
<HostTabs>
<template #pyside6>

Python 宿主不用管，默认自动回收：**空闲 10 分钟**没被取用的资产会清掉；字节总量超过 **256 MB** 时按「最久未用」淘汰（`from_file()` 的资产不占内存，只留一个路径）。要调：

```python
AxonAsset.configure(ttl=300, budget=64 << 20)   # 秒 / 字节；<=0 表示不限
AxonAsset.release(url)                          # 确实想立刻腾出来
```

</template>
<template #pywebview>

与 Python 宿主同一套 `AxonAsset`：默认自动回收（空闲 10 分钟 / 256 MB 预算），`AxonAsset.configure(...)` 可调，`AxonAsset.release(url)` 可立刻释放。

</template>
<template #tauri>

`axon_tauri_host::assets` 不做自动回收（没有 TTL / 预算）：进程结束才整体释放，或自己调 `assets::release(&url)`。

</template>
<template #mygo>

`axonmygo` 不做自动回收（没有 TTL / 预算）：进程结束才整体释放，或自己调 `axonmygo.ReleaseAsset(url)`。

</template>
</HostTabs>
:::

::: tip Range 支持随宿主不同
<HostTabs>
<template #pyside6>

Range 由 Qt / Chromium 处理，回 `206 Partial Content` + 正确的 `Content-Range`，所以**视频拖动进度条、边下边播、断点续传都能用**；越界区间框架自己拦掉（让渲染进程 seek 越界会直接 abort）。

</template>
<template #pywebview>

没有自定义 scheme，资产挂在 `http://127.0.0.1:<port>/__axon_asset/<token>/<name>` 的本机 HTTP 上；这个小服务不处理 `Range`，始终整份 `200` —— 图片和整文件下载没问题，**视频拖动暂不可用**。

</template>
<template #tauri>

自定义协议自己解析 `Range`，同样回 `206`；多区间（`Range: bytes=0-99,200-299`）不实现 multipart，按整份回 `200`（RFC 允许）；越界区间回 `416`。

</template>
<template #mygo>

自定义协议自己解析 `Range`，同样回 `206`；多区间不实现 multipart，按整份回 `200`（RFC 允许）；越界区间回 `416`。Windows 上资产 URL 是 `http://axon.localhost/asset/<token>/<name>`。

</template>
</HostTabs>
:::

::: tip 什么时候还是走通道
结构化的小数据（一屏列表、几十 KB 的 JSON）走通道更简单——不用管生命周期。只有「大」或「二进制」才值得用 URL。
:::

## 和压缩的关系

跨端传 **字符串** 时，超过 256 KB 会自动 gzip（见[调用宿主方法](/examples/call)里的接口说明），所以文本类大 payload 不用你操心；`bytes` 走 `axon://`，两者互补。
