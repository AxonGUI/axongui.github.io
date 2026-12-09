# Rust 控制器

控制器跑在进程外。Rust SDK 用 `#[axon::controller]` 给 `impl` 块生成分发，不需要手写反射；代码在仓库的 `sdk/rust/`。

SDK 还没发到 crates.io，用 git 依赖引入：

```toml
[dependencies]
axon-controller = { git = "https://github.com/AxonGUI/Axon", branch = "main" }
serde_json = "1"
```

## 三步接入

### 1. 定义控制器

```rust
use axon_controller as axon;

struct Echo { total: i32 }

#[axon::controller]
impl Echo {
    #[axon] fn add(&self, a: i32, b: i32) -> i32 { a + b }
    #[axon(name = "echo")] fn echo_text(&self, text: String) -> String { format!("remote:{text}") }
    #[axon(get = "total")] fn total(&self) -> i32 { self.total }
    #[axon(set = "total")] fn set_total(&mut self, value: i32) { self.total = value; }
}
```

### 2. 启动

```rust
fn main() {
    axon::serve(vec![Box::new(Echo { total: 0 })]);
}
```

```bash
cargo build --release -p axon-echo
./target/release/axon-echo
```

### 3. Python 侧接入

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "sdk/rust/target/release/axon-echo", [])
)
```

## 一个进程挂多个控制器

```rust
fn main() {
    axon::serve(vec![Box::new(Echo), Box::new(Math)]);
}
```

名字取类型名，同进程共享生死。

## 语义

| 约定 | 实现 |
| --- | --- |
| 方法 / 属性 | `#[axon]` 标注；`#[axon(get/set = "名字")]` 定义属性读写 |
| 命名 | 默认用 Rust 方法名；`#[axon(name = "...")]` 覆盖 |
| 参数 | `serde_json::from_value` 显式转换，整数不收小数 |
| 关键字参数 | 按参数名匹配，其余按位置 |
| 用户异常 | 返回 `Result<T, InvokeError>`；`InvokeError::typed("RangeError", "...")` 指定类型名 |
| 协议错误 | 统一 `type: "AxonInvokeError"` |

## 分发

`cargo build --release` 产出静态链接的单文件二进制（依赖 glibc；要完全静态可用 `x86_64-unknown-linux-musl` 目标）。

## 排错

- 握手失败：确认二进制在直接运行时只输出 JSON 行；`cargo build` 的日志走 stderr，不会污染协议。
- 参数报 `bad_argument`：类型对不上（例如整数参数收到小数）。
