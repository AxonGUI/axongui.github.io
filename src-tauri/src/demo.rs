//! 文档站的后端控制器：网页里每个可点击示例都落到这里的一个方法上。
//!
//! 这是 Python 版 `controller/DemoController.py` 的 Rust 对等实现——
//! 控制器名、方法名、返回值形状保持一致，文档站里 30 多个示例不用改页面。

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axon_controller::InvokeError;
use axon_tauri_host::{assets, events, runtime, store};
use serde_json::{json, Map, Value};

/// 主窗口名（也是 tauri.conf.json 里窗口的 label）。
const WEB: &str = "AxonDocs";
/// JS 侧 `new AxonStore("docs-store")` 用的 store 名。
const STORE_ID: &str = "docs-store";

/// 16×16 纯色 PNG（与 Python 版 `image()` 同色同尺寸；不引压缩库，用 zlib 的 stored 块）。
fn tiny_png() -> Vec<u8> {
    fn crc32(bytes: &[u8]) -> u32 {
        let mut crc = 0xFFFF_FFFFu32;
        for &b in bytes {
            crc ^= b as u32;
            for _ in 0..8 {
                crc = if crc & 1 != 0 {
                    (crc >> 1) ^ 0xEDB8_8320
                } else {
                    crc >> 1
                };
            }
        }
        !crc
    }
    fn adler32(bytes: &[u8]) -> u32 {
        let (mut a, mut b) = (1u32, 0u32);
        for &x in bytes {
            a = (a + x as u32) % 65521;
            b = (b + a) % 65521;
        }
        (b << 16) | a
    }
    fn chunk(tag: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let mut out = Vec::with_capacity(data.len() + 12);
        out.extend_from_slice(&(data.len() as u32).to_be_bytes());
        out.extend_from_slice(tag);
        out.extend_from_slice(data);
        let mut body = tag.to_vec();
        body.extend_from_slice(data);
        out.extend_from_slice(&crc32(&body).to_be_bytes());
        out
    }
    let (w, h) = (16u32, 16u32);
    let mut raw = Vec::with_capacity((1 + w as usize * 3) * h as usize);
    for _ in 0..h {
        raw.push(0);
        for _ in 0..w {
            raw.extend_from_slice(&[52, 81, 178]);
        }
    }
    let mut z = vec![0x78u8, 0x01];
    let len = raw.len() as u16;
    z.push(0x01);
    z.extend_from_slice(&len.to_le_bytes());
    z.extend_from_slice(&(!len).to_le_bytes());
    z.extend_from_slice(&raw);
    z.extend_from_slice(&adler32(&raw).to_be_bytes());
    let mut ihdr = Vec::new();
    ihdr.extend_from_slice(&w.to_be_bytes());
    ihdr.extend_from_slice(&h.to_be_bytes());
    ihdr.extend_from_slice(&[8, 2, 0, 0, 0]);
    let mut png = vec![0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
    png.extend(chunk(b"IHDR", &ihdr));
    png.extend(chunk(b"IDAT", &z));
    png.extend(chunk(b"IEND", &[]));
    png
}

pub struct DemoController {
    counter: i64,
    pong_log: Arc<Mutex<Vec<Value>>>,
}

impl DemoController {
    pub fn new() -> Self {
        let pong_log = Arc::new(Mutex::new(Vec::new()));
        let log = Arc::clone(&pong_log);
        events::on("demo:pong", move |args| {
            let mut guard = log.lock().unwrap_or_else(|e| e.into_inner());
            guard.push(Value::Array(args.to_vec()));
        });
        Self { counter: 0, pong_log }
    }
}

#[axon_controller::controller]
impl DemoController {
    // ---------- JS → 宿主：调用 ----------

    #[axon]
    fn add(&self, a: i64, b: i64) -> i64 {
        a + b
    }

    #[axon]
    fn with_kwargs(&self, a: i64, b: i64, label: String) -> Value {
        json!({
            "sum": a + b,
            "label": label,
            "hint": "b 与 label 是关键字参数",
        })
    }

    #[axon]
    fn delayed(&self, msg: String, ms: u64) -> String {
        let ms = ms.min(10_000);
        std::thread::sleep(Duration::from_millis(ms));
        format!("async:{msg}（等了 {ms}ms）")
    }

    #[axon]
    fn slow(&self, ms: u64) -> String {
        let ms = ms.min(20_000);
        let started = Instant::now();
        std::thread::sleep(Duration::from_millis(ms));
        format!("阻塞了 {}ms", started.elapsed().as_millis())
    }

    #[axon]
    fn fail(&self, reason: String) -> Result<(), InvokeError> {
        Err(InvokeError::typed(
            "ValueError",
            format!("这是 Rust 主动抛出的错误: {reason}"),
        ))
    }

    // ---------- 大块二进制：axon:// URL ----------

    #[axon]
    fn blob(&self, size: u64) -> String {
        let size = size.clamp(1024, 64 * 1024 * 1024) as usize;
        let data: Vec<u8> = (0..size).map(|i| ((i as u64 * 31) % 251) as u8).collect();
        assets::from_bytes(data, &format!("blob-{size}.bin"))
    }

    #[axon]
    fn image(&self) -> String {
        assets::from_bytes(tiny_png(), "demo.png")
    }

    #[axon]
    fn asset_count(&self) -> usize {
        assets::count()
    }

    #[axon]
    fn asset_release(&self, url: String) -> bool {
        assets::release(&url)
    }

    // ---------- JS → 宿主：属性 ----------

    #[axon(get = "counter")]
    fn get_counter(&self) -> i64 {
        self.counter
    }

    #[axon(set = "counter")]
    fn set_counter(&mut self, value: i64) {
        self.counter = value;
    }

    // ---------- 宿主 → JS ----------

    #[axon]
    fn call_js_mirror(&self, payload: Value) -> Result<Value, InvokeError> {
        runtime::call_js(WEB, "DocsJS", "mirror", vec![payload], 5000)
            .map_err(|message| InvokeError::typed("JSRuntimeError", message))
    }

    #[axon]
    fn read_js_value(&self) -> Result<Value, InvokeError> {
        runtime::get_js(WEB, "DocsJS", "value", 5000)
            .map_err(|message| InvokeError::typed("JSRuntimeError", message))
    }

    #[axon]
    fn write_js_value(&self, value: Value) -> Result<bool, InvokeError> {
        runtime::set_js(WEB, "DocsJS", "value", value, 5000)
            .map_err(|message| InvokeError::typed("JSRuntimeError", message))?;
        Ok(true)
    }

    // ---------- 事件 ----------

    #[axon]
    fn push_event(&self, text: String) -> bool {
        let _ = runtime::emit_to(WEB, "demo:event", &[json!(text)], 5000);
        true
    }

    #[axon]
    fn stream(&self, count: u64) -> Value {
        let count = count.clamp(1, 20);
        for i in 0..count {
            let payload = json!({"step": i + 1, "total": count});
            let _ = runtime::emit_to(WEB, "demo:progress", &[payload], 5000);
            std::thread::sleep(Duration::from_millis(150));
        }
        json!({"done": count})
    }

    #[axon]
    fn get_pong(&self) -> Value {
        let guard = self.pong_log.lock().unwrap_or_else(|e| e.into_inner());
        Value::Array(guard.clone())
    }

    // ---------- 主线程 / 广播 ----------

    #[axon]
    fn magic_gui(&self) -> bool {
        // 与 Python 版同义：回调是否在宿主 UI 主线程上执行。
        runtime::run_on_main_thread(|| runtime::is_main_thread())
    }

    #[axon]
    fn broadcast(&self, text: String) -> Value {
        let items = runtime::broadcast_js(
            "DocsJS",
            "note",
            vec![json!(text)],
            Map::new(),
            &[],
            5000,
        );
        let values: Vec<Value> = items
            .into_iter()
            .map(|item| {
                if item.get("ok").and_then(Value::as_bool).unwrap_or(false) {
                    item.get("value").cloned().unwrap_or(Value::Null)
                } else {
                    item.get("error").cloned().unwrap_or(Value::Null)
                }
            })
            .collect();
        Value::Array(values)
    }

    // ---------- 跨窗口 ----------

    #[axon]
    fn cross_open(&self) -> Result<Vec<String>, InvokeError> {
        if !runtime::has_window("charts") {
            runtime::open_window(
                "charts",
                "demo/cross-window.html",
                "Axon 文档 · charts",
                900.0,
                620.0,
            )
            .map_err(|message| InvokeError::typed("RuntimeError", message))?;
        }
        Ok(runtime::windows())
    }

    #[axon]
    fn cross_call(&self, text: String) -> Result<Value, InvokeError> {
        runtime::call_js("charts", "DocsJS", "note", vec![json!(text)], 5000)
            .map_err(|message| InvokeError::typed("JSRuntimeError", message))
    }

    #[axon]
    fn cross_broadcast(&self, text: String) -> Value {
        let items = runtime::broadcast_js(
            "DocsJS",
            "note",
            vec![json!(text)],
            Map::new(),
            &[],
            5000,
        );
        let mut map = Map::new();
        for item in items {
            let web = item
                .get("web")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let result = if item.get("ok").and_then(Value::as_bool).unwrap_or(false) {
                item.get("value").cloned().unwrap_or(Value::Null)
            } else {
                item.get("error").cloned().unwrap_or(Value::Null)
            };
            map.insert(web, result);
        }
        Value::Object(map)
    }

    #[axon]
    fn cross_emit(&self, text: String) -> Vec<String> {
        runtime::emit("demo:cross", &[json!(text)], &[]);
        runtime::windows()
    }

    #[axon]
    fn cross_close(&self) -> Result<Vec<String>, InvokeError> {
        runtime::close_window("charts")
            .map_err(|message| InvokeError::typed("RuntimeError", message))?;
        Ok(runtime::windows())
    }

    // ---------- Store ----------

    #[axon]
    fn store_read(&self, key: String) -> Value {
        store::read(STORE_ID, &key)
    }

    #[axon]
    fn store_write(&self, key: String, value: Value) -> bool {
        store::write(STORE_ID, &key, value);
        true
    }
}
