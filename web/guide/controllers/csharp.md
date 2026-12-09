# C# / .NET 控制器

控制器跑在进程外，本页讲怎么用 .NET 写一个。.NET 8 起支持；SDK 在仓库的 `sdk/dotnet/`。

## 三步接入

### 1. 定义控制器

```csharp
using Axon;

public sealed class Echo
{
    public int Total { get; set; }
    public int Add(int a, int b) => a + b;
    public string EchoText(string text) => $"remote:{text}";
    public void Boom() => throw new RangeError("remote-boom");
}
```

公开方法、公开属性就是 JS 能调用的东西。方法名首字母小写（`Add` → `add`），需要别的名字加 `[AxonName("...")]`。

### 2. 启动

```csharp
public static class Program
{
    public static int Main() => Controller.Serve(new Echo());
}
```

```bash
dotnet build -c Release
./bin/Release/net8.0/echo
```

**不要用 `dotnet run`**：构建输出会混进 stdout，协议会被污染。先 `dotnet build`，再直接运行 `bin/Release/net8.0/echo`。

### 3. Python 侧接入

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "dotnet", ["sdk/dotnet/echo/bin/Release/net8.0/echo"])
)
```

JS 侧写法不变：

```js
await Axon.Ctl.echo("hi");   // remote:hi
```

## 一个进程挂多个控制器

```csharp
public static int Main() => Controller.Serve(new Echo(), new Math());
```

控制器名取类型名（`Echo`、`Math`），同进程共享生死——进程退出，它们一起掉线。

## 语义

| 约定 | 实现 |
| --- | --- |
| 方法名 / 属性名 | 类型成员首字母小写；`[AxonName("...")]` 可覆盖 |
| 参数类型 | 按 JSON 显式转换；整数不收小数，字符串/布尔/枚举可转 |
| 关键字参数 | 按参数名绑定，未知名字报 `kwargs_unknown` |
| 用户异常 | `type` 取异常类名（`RangeError`），message 原样 |
| 协议错误 | 统一 `type: "AxonInvokeError"`，message 形如 `property_not_found: total` |
| 不存在的名字 | 读属性 / 调方法 / 给方法名赋值都明确报错，不返回静默空值 |

## 分发

```bash
dotnet publish -c Release -r linux-x64 --self-contained true -p:PublishSingleFile=true
```

产物是自带运行时的单文件，跟随桌面客户端一起分发时不必让用户装 .NET。

## 排错

- `找不到 .NET`：设置了 `DOTNET_ROOT` 却没指向安装目录。运行 `dotnet --info` 确认，再把 `DOTNET_ROOT` 指到 SDK 位置。
- 握手失败：检查是不是用了 `dotnet run`（构建日志混进了 stdout），或控制器进程提前退出。
- 参数报 `bad_argument`：整数参数收到了小数，或 JSON 类型对不上；看 message 里的参数名。
