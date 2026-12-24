# 类型补全：让 `Axon.Xxx` 有参数提示

`Axon` 是运行时才知道控制器名和方法名的（页面里注册什么，它就有什么）。所以默认情况下它被声明成 `any`：
写 `Axon.Greeter.greet(` 不会有任何提示，写错也不会报错。

`axon-gui types` 会读取控制器签名，生成类型文件，把这个洞补上：

```bash
axon-gui types
```

它会按项目里存在的宿主自动生成：

| 方向 | 输入 | 默认产物 | 编辑器里得到什么 |
| --- | --- | --- | --- |
| Python → TS | `@AxonController` 注册的类 + 类型注解 | `web/src/axon.generated.ts` | 前端 `Axon.Greeter.greet(` 有参数名与类型 |
| Rust → TS | `#[axon::controller]` 的 `impl` + `#[axon]` 方法/属性 | 同上（合并进 `AxonRegistry`） | 前端调用 Rust 控制器有补全 |
| Go → TS | `axonmygo.New(...)` 注册的 Go 结构体 | 同上 | 前端调用 Go 控制器有补全 |
| JS → Python | `AxonController.register("DocsJS", { … })` | `controller/js_controllers.py` | Python 里 `api.DocsJS.note(` 有补全 |
| JS → Rust | 同上 | `src-tauri/src/axon_generated.rs` | Rust 里 `connect().docs_js().mirror(…)` 有补全 |
| JS → Go | 同上 | `host/axon_generated.go` | Go 里 `ConnectAxonJs().DocsJS().Mirror(…)` 有补全 |

Python/Rust/Go 控制器会合并到同一张 `AxonRegistry`；前端控制器会按项目存在的宿主生成对应语言的客户端。
生成器只写项目里能识别到的方向：Tauri 项目生成 TS + Rust，MyGo 项目生成 TS + Go，PySide6 / pywebview 项目生成 TS + Python。

## 生成到哪

不带参数，一条命令按项目自动生成（相对项目根；在 `web/` 里跑也能认出来）：

| 产物 | 默认路径 | 改路径 | 说明 |
| --- | --- | --- | --- |
| Python / Rust / Go → TS | `web/src/axon.generated.ts` | `--ts-out <文件>`（别名 `--out`） | 目录会自动创建；提交进仓库 |
| JS → Python | `controller/js_controllers.py` | `--py-out <文件>` | 是**能 import 的 .py**，不是 `.pyi` |
| JS → Rust | `src-tauri/src/axon_generated.rs` | `--rust-out <文件>` | 需要 `serde_json`；在 `main.rs` 写 `mod axon_generated;` 才会编译 |
| JS → Go | `host/axon_generated.go` | `--go-out <文件>` | 默认 `package main`，可用 `--go-package` 改；依赖 `github.com/AxonGUI/Axon/sdk/go` |

自动探测规则：Python 控制器找 `controller/`、`controllers/`、`app.py` 等；Rust 找 `src-tauri/src`；Go 找 `host/`；前端源码找 `web/src`、`src`、`web`、`app`。也可以用参数显式指定：

```bash
axon-gui types                      # 自动：只生成项目里存在的方向
axon-gui types --check              # CI：校验所有生成物，过期返回 1
axon-gui types --only ts            # 只要 TS
axon-gui types --only rust --js web/src --rust-out src-tauri/src/axon_generated.rs
axon-gui types --only auto          # 默认值：按项目结构自动决定
axon-gui types --only all           # 四向全部生成（调试/验证用）
axon-gui types --rust-source crates/ui/src --go-source host --go-package main
axon-gui types --ts-out app/types/axon.ts --py-out app/js_api.py   # 换位置
axon-gui types --print              # 打印到 stdout，不写文件
```

`--only` 取值：`auto`（默认）、`ts`、`py`、`rust`、`go`、`both`（TS+Python）、`all`。`--controllers <模块>` 可指定要导入的 Python 控制器模块（可重复），`--include-internal` 会把框架内部转接台也生成进去。

几条硬性要求：

- **TS 产物必须在 tsconfig 的编译范围里**（放 `src/` 下最省事）。它靠 `declare module "axon-gui"` 生效，没被 include 就等于没生成。
- **Python 产物所在目录必须能 import**（`controller/` 有 `__init__.py` 就行），因为 `connect()` 是运行时真实代码。
- **Rust 客户端文件要被模块引用**（例如 `main.rs` 里 `mod axon_generated;`），并保证 crate 依赖里有 `serde_json`。
- **Go 客户端文件要放在 Go 包目录里**（默认 `host/`），构建该包时会自动编译。

## 生成的东西长什么样

### Python → TS

Python 侧这样写：

```python
from axon import AxonController

@AxonController("MainView")
class Greeter:
    counter: int = 0

    def greet(self, name: str, times: int = 1) -> str:
        return "、".join([f"你好，{name}！"] * times)
```

跑一次 `axon-gui types`，得到：

```ts
// web/src/axon.generated.ts —— 自动生成，勿手改
export interface AxonRegistry {
  /** 窗口: MainView */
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

Tauri 模板的控制器写在 Rust 里，生成器直接扫描源码（不展开宏）：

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

生成到同一个 `AxonRegistry`：

```ts
export interface AxonRegistry {
  /** 窗口: * */
  Greeter: {
    greet(name: string): Promise<string>;
    add(a: number, b: number): Promise<number>;
    find(query: string): Promise<Array<Item>>;
  };
}
```

### Go → TS

MyGo 模板的控制器写在 Go 里，生成器扫描注册的结构体与导出方法：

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

生成的 TS 里，字段名取 `axon` tag（没有则取首字母小写），方法名同理，返回末尾的 `error` 会被剥掉并保留可空/可失败语义。

## 效果

```ts
// 以前：全是 any，写错也不报
const text = await Axon.Greeter.greet("Axon", 2);

// 现在：参数名、类型、返回值都有；写错会直接报编译错误
const text: string = await Axon.Greeter.greet("Axon", 2);
await Axon.Greeter.greet(42);        // ✗ 类型错误：number 不能赋给 string
await Axon.Greeter.grete("Axon");    // ✗ 类型错误：不存在的方法
```

异步那一层也照顾到了：Python 的 `def` 和 `async def` 到 JS 都是 `Promise`，所以生成物里统一是 `Promise<返回类型>`，
`await` 之后就是返回值本身。Rust/Go 的同步方法同样生成成 `Promise<…>`。

## 悬停看生成后的类型

下面的 `declare module` 就是生成文件的形状；悬停 `Axon`、`add`、`sum` 看类型怎么一路传下去。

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

## 什么时候要重跑

只要**控制器的签名变了**就要重跑：

- 加了新方法 / 删了方法
- 改了参数名、参数类型、默认值（默认值 → `可选`）
- 加了新控制器
- 改了返回值类型

三种触发方式，按你的项目选：

```bash
# 1. 手动（最直接）
axon-gui types

# 2. Vite 插件：dev 启动时、保存文件时自动重生成（约 150ms）
#    vite.config.ts
import { axonTypes } from "axon-gui/vite-plugin";
export default defineConfig({
  plugins: [vue(), axonTypes({ args: ["--controllers", "controller"] })],
});

# 3. CI 里只校验不写文件（生成物过期就让流水线红）
axon-gui types --check
```

<HostTabs>
<template #pyside6>

3 套框架模板（Vue / React / Angular）都已经带好。Vue / React 的 `npm run dev` 由 Vite 插件自动重生成；Angular 的 `npm run dev` / `npm start` 通过 `web/scripts/axon-dev.mjs` 在启动和保存时自动重生成。

```bash
npm run types        # 手动重新生成
npm run types:check  # 校验（CI 用）
```

</template>
<template #pywebview>

pywebview 的 4 套模板（Vue / React / Angular / vanilla）都已经带好，`npm run dev` 都会在启动和保存时自动重生成（vanilla 用 Vite 插件，Angular 用包装脚本）：

```bash
npm run types        # 手动重新生成
npm run types:check  # 校验（CI 用）
```

</template>
<template #tauri>

3 套 Tauri 模板的控制器写在 Rust 里，`npm run dev` 会自动重新生成（Vue / React 用 Vite 插件，Angular 用包装脚本）。`npm run types` 会扫描 `src-tauri/src` 并重新生成 `web/src/axon.generated.ts`；同时生成 `src-tauri/src/axon_generated.rs`，模板的 `main.rs` 已经 `mod axon_generated;`。

```bash
npm run types
npm run types:check
```

</template>
<template #mygo>

3 套 MyGo 模板的控制器写在 Go 里，`npm run dev` 会自动重新生成（Vue / React 用 Vite 插件，Angular 用包装脚本）。`npm run types` 会扫描 `host/` 并重新生成 `web/src/axon.generated.ts`；同时生成 `host/axon_generated.go`。

```bash
npm run types
npm run types:check
```

</template>
</HostTabs>

::: tip 默认自动、构建不跑生成器
13 套模板的入口都注册了一个示例前端控制器 `Page`，所以两端生成物开箱非空。`vite build` / `npm run build` 不跑生成器（生成器要 Python 环境，构建不该依赖它）；开发时 `npm run dev` 自动生成，构建走已提交的生成物，CI 用 `--check` 兜住漂移。插件和 CLI 都会忽略自己写出的文件，不会因为重新生成而循环触发。
:::

## 反向：从 Python / Rust / Go 调前端

前端注册的控制器对后端来说也是「运行时才知道」。生成器用 TypeScript 编译器读 `AxonController.register`，为存在的宿主生成客户端：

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
axon-gui types                 # 自动找到 web/src，按宿主生成 Python / Rust / Go 客户端
axon-gui types --js web/src    # 前端源码不在默认位置时显式指定
```

### JS → Python

```python
# controller/js_controllers.py —— 自动生成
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
// src-tauri/src/axon_generated.rs —— 自动生成
let api = axon_generated::connect();
let value: String = api.docs_js().mirror(payload, Some("tag".into()))?;
let n: f64 = api.docs_js().sleep_echo(100.0)?;
```

在 `main.rs` 加 `mod axon_generated;`，并确保依赖里有 `serde_json`。

### JS → Go

```go
// host/axon_generated.go —— 自动生成
api := ConnectAxonJs()
value, err := api.DocsJS().Mirror(payload, &label)
n, err := api.DocsJS().SleepEcho(100)
```

## 它不做什么

- **不是运行时校验**：类型只在编辑器/编译期生效，传错参数不会在运行时报错（那是你控制器方法自己的事）。
- **不会替你写注解**：Python 控制器没有类型注解的成员会生成成 `any` / `Any`（不报错，但也没有补全）。想要补全就写注解。
- **Rust / Go 是静态源码扫描**：只识别 `#[axon::controller]` / `#[axon_controller::controller]` + `#[axon]` 属性，以及 Go 的注册调用（`axonmygo.New(...)`、`axon.NewHost(...).Register(...)` 等）与导出结构体；不展开宏、不分析泛型/嵌入字段，动态生成的控制器会跳过。
- **纯 JS 项目只能拿方法名**：`.js` 没有类型信息，生成物里参数一律 `any`。
- **跨窗口是并集**：`AxonCross.web("charts").DocsJS` 只能拿到所有窗口注册的 JS 控制器并集，拿不到「这台窗口特有」的那些。
- **不支持动态拼接出来的控制器**：`AxonController.register(name, obj)` 里 `name` 是变量时跳过（生成器只认字面量）。

## 类型映射

| Python 写法 | 生成的 TS |
| --- | --- |
| `def f(a: int, b: str = "x") -> bool` | `f(a: number, b?: string): Promise<boolean>` |
| `def f(items: list[str]) -> dict[str, int]` | `f(items: Array<string>): Promise<Record<string, number>>` |
| `def f(x: int \| None = None) -> None` | `f(x?: number \| null): Promise<null>` |
| `def f(*args: int, **kwargs: Any) -> Any` | `f(...args: Array<number>): Promise<any>` |
| `counter: int = 0`（属性） | `counter: number` |
| `TypedDict` / `dataclass` / pydantic 模型 | 内联对象 `{ … }` |

| Rust 写法 | 生成的 TS |
| --- | --- |
| `i64` / `u32` / `f64` / `usize` | `number` |
| `String` / `&str` | `string` |
| `bool` | `boolean` |
| `Vec<T>` / `[T; N]` | `Array<T>` |
| `HashMap<String, T>` / `BTreeMap<String, T>` | `Record<string, T>` |
| `Option<T>` | `T \| null` |
| `Result<T, E>` | `Promise<T>`（错误走调用失败） |
| `serde_json::Value` | `any` |
| 自定义 `struct` | 内联对象 `{ … }` |

| Go 写法 | 生成的 TS |
| --- | --- |
| `int` / `int64` / `uint` / `float64` | `number` |
| `string` / `time.Time` | `string` |
| `bool` | `boolean` |
| `[]T` / `[N]T` | `Array<T>` |
| `map[string]T` | `Record<string, T>` |
| `*T` | `T \| null` |
| 末尾 `error` | 从参数表剥掉，调用失败时 reject |
| `any` / `interface{}` | `any` |
| 自定义 `struct` | 内联对象 `{ … }` |

写全类型签名的控制器，前端几乎是「有文档的 SDK」；不写类型的，就退回 `any`——两种都能跑，只是体验不同。
