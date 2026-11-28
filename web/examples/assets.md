# 大块数据：文件、图片、二进制

通道适合传「小、结构化、要立刻处理」的数据。反过来，**图片、PDF、视频、导出文件、几 MB 的日志**这类东西，走通道要先 base64（体积 +33%）、再塞进 JSON、两端各复制一遍。Axon 的做法是：Python 把字节登记成一个 URL，浏览器自己去取，数据完全不经过通道。

| | 走通道 | 走 `axon://` URL |
| --- | --- | --- |
| 1 MB 二进制 | base64 后 1.33 MB，两端各一次复制 | 原始 1 MB，Chromium 直接读 |
| 5 MB 图片 | 卡顿、内存翻倍 | 正常显示，可流式 |
| 视频 | 基本不可行 | `<video src>` 可用（拖动进度条暂不支持） |
| 前端写法 | 先 `await` 拿数据再转 blob | 直接把 URL 给 `src` / `fetch` |

## Python 侧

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

三个函数：

| 函数 | 说明 |
| --- | --- |
| `AxonAsset.from_bytes(data, name="blob", mime=None)` | 一段 `bytes` → URL；`mime` 默认按文件名猜 |
| `AxonAsset.from_file(path, name=None)` | 本地文件 → URL（**不读进内存**，请求时才打开） |
| `AxonAsset.release(url)` / `clear()` / `count()` | 释放 / 全清 / 当前数量 |

只保留类方法：`AxonAsset.from_bytes(...)` / `AxonAsset.from_file(...)`（早期版本还有模块级别名，已删除）。

URL 形如 `axon://asset/<token>/<文件名>`：token 决定内容，文件名只影响 `Content-Type` 和下载时的默认名。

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

`<LiveDemo id="asset" />

Python 生成 2 MB 二进制登记成 URL，前端 `fetch` 回来：上面这条消息流里能看到 URL、字节数和耗时——数据没有经过通道。

## 要注意的

::: info 什么时候释放
不用管，默认自动回收：**空闲 10 分钟**没被取用的资产会清掉；字节总量超过 **256 MB** 时按「最久未用」淘汰
（`from_file()` 的资产不占内存，只留一个路径）。要调：

```python
AxonAsset.configure(ttl=300, budget=64 << 20)   # 秒 / 字节；<=0 表示不限
AxonAsset.release(url)                          # 确实想立刻腾出来
```
:::

::: tip 支持 Range（视频能拖）
`axon://` 支持分段请求：媒体栈发 `Range: bytes=…` 时，框架回 `206 Partial Content` + 正确的
`Content-Range`，所以**视频拖动进度条、边下边播、断点续传都能用**。两点边界：

- 多区间（`Range: bytes=0-99,200-299`）不实现 multipart；这种请求按整份内容回 `200`（RFC 允许）。
- 越界区间（起点 ≥ 文件长度）直接拒掉，回 `400`——这是刻意的：放任 Qt 去 seek 越界位置会让渲染进程直接 abort。
:::

::: tip 什么时候还是走通道
结构化的小数据（一屏列表、几十 KB 的 JSON）走通道更简单——不用管生命周期。只有「大」或「二进制」才值得用 URL。
:::

## 和压缩的关系

跨端传 **字符串** 时，超过 256 KB 会自动 gzip（见[调用 Python 方法](/examples/call)里的接口说明），所以文本类大 payload 不用你操心；`bytes` 走 `axon://`，两者互补。
