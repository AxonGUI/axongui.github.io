//! AxonDocs 文档站客户端：Rust / Tauri 宿主。
//!
//! 页面与 Python 版客户端用的是同一份 VitePress 构建产物（打进 `frontendDist`），
//! 宿主侧换成一个 Rust 控制器（`DemoController`）——文档里的每个示例两端都能点。

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod demo;

use axon_tauri_host::builder;

fn web_root() -> std::path::PathBuf {
    let exe = std::env::current_exe().unwrap_or_default();
    let next_to_exe = exe.parent().map(|dir| dir.join("web")).unwrap_or_default();
    if next_to_exe.join("index.html").exists() {
        return next_to_exe;
    }
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../web/.vitepress/dist")
}

fn main() {
    let controller = Box::new(demo::DemoController::new());
    builder(vec![controller], web_root())
        .run(tauri::generate_context!())
        .expect("Tauri 启动失败");
}
