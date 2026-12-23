# Big data: files, images, binary

The channel is for small, structured data you need to act on right away. For **images, PDFs, video, exported files, multi-MB logs**, going through the channel means base64 first (+33% size), then JSON, then a copy on each side. Axon's answer: the host registers the bytes as a URL, the browser fetches it directly — the payload never touches the channel.

| | Through the channel | Through an `axon://` URL |
| --- | --- | --- |
| 1 MB binary | 1.33 MB after base64, copied twice | the original 1 MB, read by Chromium |
| 5 MB image | jank, double memory | renders, streams |
| Video | basically impossible | `<video src>` works (seeking not supported yet) |
| Frontend code | `await` data, convert to blob | hand the URL to `src` / `fetch` |

## Host side

<LangTabs>
<template #python>

```python [controller/Report.py]
from axon import AxonAsset, AxonController

@AxonController("MainView")
class Report:
    def chart_url(self) -> str:
        png = build_chart_png()                      # your own bytes
        return AxonAsset.from_bytes(png, name="chart.png")  # → axon://asset/<token>/chart.png

    def export_url(self) -> str:
        return AxonAsset.from_file("/tmp/report.pdf")     # file stays on disk

    def drop(self, url: str) -> bool:
        return AxonAsset.release(url)                # free it early; otherwise kept until exit
```

| Function | Purpose |
| --- | --- |
| `AxonAsset.from_bytes(data, name="blob", mime=None)` | `bytes` → URL; `mime` is guessed from the name |
| `AxonAsset.from_file(path, name=None)` | local file → URL (**not read into memory**; opened per request) |
| `AxonAsset.release(url)` / `clear()` / `count()` | release / clear all / how many are held |

Class methods only: `AxonAsset.from_bytes(...)` / `AxonAsset.from_file(...)` (the early module-level aliases were removed).

</template>
<template #rust>

The Tauri host ships `axon_tauri_host::assets`: the same "register bytes → URL", with the same
`axon://asset/<token>/<filename>` shape.

```rust [src-tauri/src/main.rs]
use axon_tauri_host::assets;

#[axon_controller::controller]
impl Report {
    #[axon]
    fn chart_url(&self) -> String {
        let png: Vec<u8> = build_chart_png();              // your own bytes
        assets::from_bytes(png, "chart.png")               // → axon://asset/<token>/chart.png
    }

    #[axon]
    fn export_url(&self) -> String {
        assets::from_file("/tmp/report.pdf".into())        // file stays on disk
    }

    #[axon]
    fn drop(&self, url: String) -> bool {
        assets::release(&url)                              // free it early
    }
}
```

| Function | Purpose |
| --- | --- |
| `assets::from_bytes(data: Vec<u8>, name: &str) -> String` | bytes → URL; MIME guessed from the extension (png/jpg/svg/txt/html/js/json, otherwise `application/octet-stream`) |
| `assets::from_file(path: PathBuf) -> String` | local file → URL (read per request) |
| `assets::release(&url) -> bool` / `assets::count() -> usize` | release / how many are held |

The Tauri asset table has no TTL or total budget; call `release` yourself when memory matters.

</template>
<template #go>

```go [main.go]
import axonmygo "github.com/AxonGUI/Axon/hosts/go/mygo"

func (r *Report) Chart_url() string {
	png := buildChartPNG()                       // your own bytes
	return axonmygo.FromBytes(png, "chart.png")  // → axon://asset/<token>/chart.png
}

func (r *Report) Export_url() string {
	return axonmygo.FromFile("/tmp/report.pdf")  // file stays on disk
}

func (r *Report) Drop(url string) bool {
	return axonmygo.ReleaseAsset(url)            // free it early; otherwise kept until exit
}
```

| Function | Purpose |
| --- | --- |
| `axonmygo.FromBytes(data []byte, name string) string` | bytes → URL; MIME guessed from the file name |
| `axonmygo.FromFile(path string) string` | local file → URL (**not read into memory**; opened per request) |
| `axonmygo.ReleaseAsset(url string) bool` / `AssetCount() int` | release / how many are held |

The Go host has no TTL or total budget; call `ReleaseAsset` yourself when memory matters.

</template>
</LangTabs>

The URL looks like `axon://asset/<token>/<filename>`: the token selects the content, the filename only drives `Content-Type` and the default download name.

<LiveDemo id="asset" />

The Python host makes 2 MB of bytes, registers them as a URL, and the frontend fetches them: the message stream above shows the URL, the byte count and the time — nothing went through the channel.

## JS side

Once you have the URL it is plain web code — no Axon API involved:

::: code-group

```js twoslash [Image]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const url = await Axon.Report.chart_url();
document.querySelector("#chart").src = url;          // <img src="axon://asset/…">
```

```js twoslash [Read bytes]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const url = await Axon.Report.export_url();
const buf = await (await fetch(url)).arrayBuffer();   // 1 MB in a few ms
console.log(buf.byteLength);
```

```js twoslash [Download]
// @noErrors
import { Axon, AxonCall, AxonController, AxonCross, AxonEvent, AxonInit, AxonStore } from "axon-gui";
await AxonInit();
const WEB = "MainView";
// ---cut---
const url = await Axon.Report.export_url();
const a = document.createElement("a");
a.href = url;
a.download = "report.pdf";     // the filename comes from the end of the URL
a.click();
```

:::

## Watch out for

::: info When are assets released?
<HostTabs>
<template #pyside6>

Nothing to do: **assets idle for 10 minutes** are dropped, and once the byte total exceeds **256 MB** the least-recently-used ones are evicted (`from_file()` assets hold no memory, only a path). To tune:

```python
AxonAsset.configure(ttl=300, budget=64 << 20)   # seconds / bytes; <=0 disables
AxonAsset.release(url)                          # when you really want it gone now
```

</template>
<template #pywebview>

Same `AxonAsset` as the Python host: automatic eviction by default (10 minutes idle / 256 MB budget), tunable with `AxonAsset.configure(...)`, and `AxonAsset.release(url)` frees one immediately.

</template>
<template #tauri>

`axon_tauri_host::assets` does no automatic eviction (no TTL / budget): assets live until the process exits, or you call `assets::release(&url)`.

</template>
<template #mygo>

`axonmygo` does no automatic eviction (no TTL / budget): assets live until the process exits, or you call `axonmygo.ReleaseAsset(url)`.

</template>
</HostTabs>
:::

::: tip Range support depends on the host
<HostTabs>
<template #pyside6>

Qt / Chromium handles the Range and answers `206 Partial Content` with a correct `Content-Range`, so **video seeking, progressive playback and resumable downloads work**; the framework rejects an out-of-bounds range up front (letting the renderer seek past EOF aborts it).

</template>
<template #pywebview>

There is no custom scheme; assets are served over a local HTTP server at `http://127.0.0.1:<port>/__axon_asset/<token>/<name>`. That tiny server does not handle `Range` and always returns the full `200` — fine for images and whole-file downloads, **video seeking is not available yet**.

</template>
<template #tauri>

The custom protocol parses `Range` itself and also answers `206`; multi-range requests (`Range: bytes=0-99,200-299`) are not implemented as multipart and fall back to a full `200` (RFC 7233 allows that); out-of-bounds ranges answer `416`.

</template>
<template #mygo>

The custom protocol parses `Range` itself and also answers `206`; multi-range requests are not implemented as multipart and fall back to a full `200` (RFC 7233 allows that); out-of-bounds ranges answer `416`. On Windows the asset URL is `http://axon.localhost/asset/<token>/<name>`.

</template>
</HostTabs>
:::

::: tip When to stay on the channel
Small structured data (one screen of a list, tens of KB of JSON) is simpler through the channel — no lifetime to manage. Use URLs only for "big" or "binary".
:::

## Relation to compression

Strings larger than 256 KB are gzipped automatically across the channel, so big *text* payloads are handled for you; `bytes` go through `axon://`. The two are complementary.
