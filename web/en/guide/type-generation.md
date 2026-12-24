# Type generation: give `Axon.Xxx` real signatures

`Axon` only knows its controllers at runtime (whatever the page registers), so it is declared as `any`:
`Axon.Greeter.greet(` completes nothing and mistyped calls compile fine.

`axon-gui types` reads controller signatures and emits type files that close that gap:

```bash
axon-gui types
```

It generates whichever directions the project actually has:

| Direction | Input | Default output | What you get in the editor |
| --- | --- | --- | --- |
| Python → TS | classes registered with `@AxonController` + annotations | `web/src/axon.generated.ts` | `Axon.Greeter.greet(` completes parameter names and types |
| Rust → TS | `impl` marked `#[axon::controller]` + `#[axon]` methods/properties | same file (merged into `AxonRegistry`) | frontend calls to Rust controllers are typed |
| Go → TS | Go structs registered with `axonmygo.New(...)` | same file | frontend calls to Go controllers are typed |
| JS → Python | `AxonController.register("DocsJS", { … })` | `controller/js_controllers.py` | `api.DocsJS.note(` completes in Python |
| JS → Rust | same | `src-tauri/src/axon_generated.rs` | `connect().docs_js().mirror(…)` completes in Rust |
| JS → Go | same | `host/axon_generated.go` | `ConnectAxonJs().DocsJS().Mirror(…)` completes in Go |

Python, Rust and Go controllers are merged into one `AxonRegistry`; frontend controllers are emitted as clients for the
hosts present in the project. The generator only writes the directions it detects: Tauri projects get TS + Rust, MyGo
projects get TS + Go, PySide6 / pywebview projects get TS + Python.

## Where the files go

One command with no arguments detects the project layout (it works from `web/` too) and writes:

| Artifact | Default path | Override | Notes |
| --- | --- | --- | --- |
| Python / Rust / Go → TS | `web/src/axon.generated.ts` | `--ts-out <file>` (alias `--out`) | Parent dirs are created; commit it |
| JS → Python | `controller/js_controllers.py` | `--py-out <file>` | A **runnable .py**, not a `.pyi` |
| JS → Rust | `src-tauri/src/axon_generated.rs` | `--rust-out <file>` | Needs `serde_json`; add `mod axon_generated;` in `main.rs` so it is compiled |
| JS → Go | `host/axon_generated.go` | `--go-out <file>` | `package main` by default (`--go-package` changes it); imports `github.com/AxonGUI/Axon/sdk/go` |

Auto detection: Python controllers come from `controller/`, `controllers/`, `app.py`, etc.; Rust from `src-tauri/src`;
Go from `host/`; frontend sources from `web/src`, `src`, `web`, `app`. Pass flags to override:

```bash
axon-gui types                      # auto: only directions present in the project
axon-gui types --check              # CI: verify generated files, exit 1 when stale
axon-gui types --only ts            # TS only
axon-gui types --only rust --js web/src --rust-out src-tauri/src/axon_generated.rs
axon-gui types --only auto          # default: infer from project layout
axon-gui types --only all           # generate all four directions (debugging/verification)
axon-gui types --rust-source crates/ui/src --go-source host --go-package main
axon-gui types --ts-out app/types/axon.ts --py-out app/js_api.py   # custom paths
axon-gui types --print              # print to stdout instead of writing
```

`--only` accepts `auto` (default), `ts`, `py`, `rust`, `go`, `both` (TS + Python) and `all`. `--controllers <module>`
selects Python controller modules to import (repeatable), and `--include-internal` includes framework-internal bridge
controllers.

Hard requirements:

- **The TS file must be inside your tsconfig's program** (under `src/` is easiest). It works through
  `declare module "axon-gui"`; if nothing includes it, nothing happens.
- **The Python file's directory must be importable** (give `controller/` an `__init__.py`), because `connect()` is
  real runtime code.
- **The Rust client file must be referenced as a module** (for example `mod axon_generated;` in `main.rs`), and the
  crate needs `serde_json`.
- **The Go client file must live in a Go package directory** (default `host/`); building that package compiles it.

## What gets generated

### Python → TS

```python
from axon import AxonController

@AxonController("MainView")
class Greeter:
    counter: int = 0

    def greet(self, name: str, times: int = 1) -> str:
        return "、".join([f"你好，{name}！"] * times)
```

```ts
// web/src/axon.generated.ts — generated, do not edit
export interface AxonRegistry {
  /** Window: MainView */
  Greeter: {
    greet(name: string, times?: number): Promise<string>;
    counter: number;
  };
}

declare module "axon-gui" {
  interface AxonControllers extends AxonRegistry {}
}
```

### Rust → TS

Tauri templates keep controllers in Rust; the generator scans the source directly (no macro expansion):

```rust
struct Greeter;

#[axon_controller::controller]
impl Greeter {
    #[axon]
    fn greet(&self, name: String) -> String {
        format!("你好，{name}！")
    }

    #[axon]
    fn add(&self, a: i64, b: i64) -> i64 { a + b }

    #[axon(name = "find")]
    fn find_item(&self, query: String) -> Result<Vec<Item>, String> { … }
}
```

That lands in the same `AxonRegistry`:

```ts
export interface AxonRegistry {
  /** Window: * */
  Greeter: {
    greet(name: string): Promise<string>;
    add(a: number, b: number): Promise<number>;
    find(query: string): Promise<Array<Item>>;
  };
}
```

### Go → TS

MyGo templates keep controllers in Go; the generator scans registered structs and exported methods:

```go
type Greeter struct {
    Prefix string `axon:"prefix"`
}

func (g *Greeter) Greet(name string) string { … }
func (g *Greeter) Add(a, b int) int         { return a + b }

func main() {
    axonmygo.New(webRoot, &Greeter{})
}
```

Property names come from the `axon` tag (or lower-first field name); method names are lower-first too, and a trailing
`error` return is stripped.

## Effect

```ts
// Before: everything is any
const text = await Axon.Greeter.greet("Axon", 2);

// After: names, types and return values; mistakes fail to compile
const text: string = await Axon.Greeter.greet("Axon", 2);
await Axon.Greeter.greet(42);     // ✗ number is not assignable to string
await Axon.Greeter.grete("Axon"); // ✗ no such method
```

The async layer is handled too: both `def` and `async def` become `Promise` in JS, so the generated signature is always
`Promise<ReturnType>` and `await` gives you the value. Sync Rust/Go methods become `Promise<…>` as well.

## Hover to see the generated types

That `declare module` block is exactly what the generator writes; hover `Axon`, `add` and `sum` to watch the type travel.

```ts twoslash
import { Axon } from "axon-gui";

declare module "axon-gui" {
  interface AxonControllers {
    DemoController: {
      add(a: number, b: number): Promise<number>;
    };
  }
}

async function demo() {
  const sum = await Axon.DemoController.add(1, 2);
  return sum.toFixed(1);
}
```

## When to regenerate

Whenever controller signatures change: new/removed methods, renamed or retyped parameters (defaults become optional),
new controllers, changed return types.

```bash
axon-gui types        # manual
axon-gui types --check  # CI: fail when a generated file is stale
```

Or let the Vite plugin do it while you work (dev start and on save, ~150 ms):

```ts
import { axonTypes } from "axon-gui/vite-plugin";
export default defineConfig({
  plugins: [vue(), axonTypes({ args: ["--controllers", "controller"] })],
});
```

<HostTabs>
<template #pyside6>

The 3 framework templates (Vue / React / Angular) ship. Vue / React regenerate automatically on `npm run dev` via the Vite plugin; Angular uses the `web/scripts/axon-dev.mjs` wrapper for `npm run dev` / `npm start` (regenerates on start and on save).

```bash
npm run types        # manual regenerate
npm run types:check  # verify (used by CI)
```

</template>
<template #pywebview>

All 4 pywebview templates (Vue / React / Angular / vanilla) ship; every `npm run dev` regenerates on start and on save (vanilla uses the Vite plugin, Angular uses the wrapper).

```bash
npm run types        # manual regenerate
npm run types:check  # verify (used by CI)
```

</template>
<template #tauri>

The 3 Tauri templates keep controllers in Rust. `npm run dev` regenerates automatically (Vite plugin for Vue / React, wrapper for Angular). `npm run types` scans `src-tauri/src` and regenerates
`web/src/axon.generated.ts`; it also writes `src-tauri/src/axon_generated.rs`, and the template's `main.rs` already has
`mod axon_generated;`.

```bash
npm run types
npm run types:check
```

</template>
<template #mygo>

The 3 MyGo templates keep controllers in Go. `npm run dev` regenerates automatically (Vite plugin for Vue / React, wrapper for Angular). `npm run types` scans `host/` and regenerates `web/src/axon.generated.ts`;
it also writes `host/axon_generated.go`.

```bash
npm run types
npm run types:check
```

</template>
</HostTabs>

::: tip Automatic by default, no generator during build
Every template entry registers a sample frontend controller `Page`, so both directions are non-empty out of the box. `vite build` / `npm run build` never runs the generator (it needs a Python environment and builds should not); development regenerates on `npm run dev`, builds use the committed generated files, and CI catches drift with `--check`. Both the plugin and the CLI ignore their own outputs, so regeneration cannot loop.
:::

## Reverse direction: calling frontend code from Python / Rust / Go

Frontend controllers are runtime-known too. The generator reads `AxonController.register` with the TypeScript compiler
and emits clients for the hosts present:

```ts
AxonController.register("DocsJS", {
  value: 7,
  mirror(payload: { hello: string }, label?: string) {
    return { mirrored: payload, label };
  },
  sleepEcho(ms: number) {
    return new Promise<number>((resolve) => setTimeout(() => resolve(ms), ms));
  },
});
```

```bash
axon-gui types                 # auto-detects web/src and emits clients for present hosts
axon-gui types --js web/src    # explicit frontend source directory
```

### JS → Python

```python
# controller/js_controllers.py — generated
class DocsJS(Protocol):
    value: float
    def mirror(self, payload: dict[str, Any], label: str | None = None) -> dict[str, Any]: ...
    def sleepEcho(self, ms: float) -> float: ...

def connect(web_name: str = "*") -> AxonJsApi: ...
```

```python
from controller.js_controllers import connect

api = connect("MainView")
mirrored = api.DocsJS.mirror({"hello": "world"}, "tag").result(5)
```

### JS → Rust

```rust
// src-tauri/src/axon_generated.rs — generated
let api = axon_generated::connect();
let value: String = api.docs_js().mirror(payload, Some("tag".into()))?;
let n: f64 = api.docs_js().sleep_echo(100.0)?;
```

Add `mod axon_generated;` to `main.rs` and keep `serde_json` in the crate dependencies.

### JS → Go

```go
// host/axon_generated.go — generated
api := ConnectAxonJs()
value, err := api.DocsJS().Mirror(payload, &label)
n, err := api.DocsJS().SleepEcho(100)
```

## What it does not do

- **No runtime validation** — types are editor/compile-time only.
- **No annotations, no completion** — unannotated Python members become `any` / `Any`.
- **Rust / Go are static source scans** — only `#[axon::controller]` / `#[axon_controller::controller]` with `#[axon]`
  attributes, and Go registration calls (`axonmygo.New(...)`, `axon.NewHost(...).Register(...)`, etc.) plus exported
  structs are recognized; macros are not expanded, generics and embedded fields are not analyzed, and dynamically
  generated controllers are skipped.
- **Plain JS projects only get method names** — parameters degrade to `any`.
- **Cross-window is a union** — `AxonCross.web("charts").DocsJS` sees every window's controllers, not per-window ones.
- **Dynamic registration names are skipped** — the generator only understands string literals.

## Type mapping

| Python | Generated TS |
| --- | --- |
| `def f(a: int, b: str = "x") -> bool` | `f(a: number, b?: string): Promise<boolean>` |
| `def f(items: list[str]) -> dict[str, int]` | `f(items: Array<string>): Promise<Record<string, number>>` |
| `def f(x: int \| None = None) -> None` | `f(x?: number \| null): Promise<null>` |
| `def f(*args: int, **kwargs: Any) -> Any` | `f(...args: Array<number>): Promise<any>` |
| `counter: int = 0` | `counter: number` |
| `TypedDict` / dataclass / pydantic model | inline object `{ … }` |

| Rust | Generated TS |
| --- | --- |
| `i64` / `u32` / `f64` / `usize` | `number` |
| `String` / `&str` | `string` |
| `bool` | `boolean` |
| `Vec<T>` / `[T; N]` | `Array<T>` |
| `HashMap<String, T>` / `BTreeMap<String, T>` | `Record<string, T>` |
| `Option<T>` | `T \| null` |
| `Result<T, E>` | `Promise<T>` (errors reject the call) |
| `serde_json::Value` | `any` |
| custom `struct` | inline object `{ … }` |

| Go | Generated TS |
| --- | --- |
| `int` / `int64` / `uint` / `float64` | `number` |
| `string` / `time.Time` | `string` |
| `bool` | `boolean` |
| `[]T` / `[N]T` | `Array<T>` |
| `map[string]T` | `Record<string, T>` |
| `*T` | `T \| null` |
| trailing `error` | removed from the parameter list; rejects on failure |
| `any` / `interface{}` | `any` |
| custom `struct` | inline object `{ … }` |

Fully annotated controllers read like a documented SDK on the frontend; unannotated ones fall back to `any` — both work.
