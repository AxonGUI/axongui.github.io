# Rust controllers

Controllers run out of process. The Rust SDK generates dispatch from an `impl` block with `#[axon::controller]` — no hand-written reflection. Code: `sdk/rust/`.

The SDK is not on crates.io yet; pull it as a git dependency:

```toml
[dependencies]
axon-controller = { git = "https://github.com/AxonGUI/Axon", branch = "main" }
serde_json = "1"
```

## Three steps

### 1. Define the controller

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

### 2. Start it

```rust
fn main() {
    axon::serve(vec![Box::new(Echo { total: 0 })]);
}
```

```bash
cargo build --release -p axon-echo
./target/release/axon-echo
```

### 3. Wire it up from Python

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "sdk/rust/target/release/axon-echo", [])
)
```

## Several controllers in one process

```rust
fn main() {
    axon::serve(vec![Box::new(Echo), Box::new(Math)]);
}
```

Names come from the type; they share the process lifetime.

## Semantics

| Convention | Behaviour |
| --- | --- |
| Methods / properties | `#[axon]`; `#[axon(get/set = "name")]` defines property access |
| Names | the Rust method name by default; `#[axon(name = "...")]` overrides |
| Arguments | explicit `serde_json::from_value`; integers reject fractions |
| Keyword arguments | matched by parameter name, rest by position |
| User errors | return `Result<T, InvokeError>`; `InvokeError::typed("RangeError", "...")` sets the type name |
| Protocol errors | always `type: "AxonInvokeError"` |

## Distribution

`cargo build --release` produces a single statically linked binary (glibc); use the `x86_64-unknown-linux-musl` target for fully static builds.

## Troubleshooting

- Handshake never arrives: make sure the binary prints only JSON lines on stdout; `cargo build` logs go to stderr.
- `bad_argument`: type mismatch (for example a fraction passed to an integer parameter).
