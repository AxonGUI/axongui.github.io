# C# / .NET controllers

A controller runs out of process; this page shows how to write one in .NET 8. The SDK lives in `sdk/dotnet/` of the repository.

## Three steps

### 1. Define the controller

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

Public methods and public properties are what JS can call. Names are lower-camel (`Add` → `add`); override with `[AxonName("...")]`.

### 2. Start it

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

**Do not use `dotnet run`**: build output goes to stdout and corrupts the protocol. Build first, then run the binary.

### 3. Wire it up from Python

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "dotnet", ["sdk/dotnet/echo/bin/Release/net8.0/echo"])
)
```

JS code does not change:

```js
await Axon.Ctl.echo("hi");   // remote:hi
```

## Several controllers in one process

```csharp
public static int Main() => Controller.Serve(new Echo(), new Math());
```

Names come from the type (`Echo`, `Math`). They share the process lifetime: when it exits, they all go offline together.

## Semantics

| Convention | Behaviour |
| --- | --- |
| Names | lower-camel of the member; `[AxonName("...")]` overrides |
| Arguments | converted from JSON explicitly; integers reject fractions, strings/bools/enums convert |
| Keyword arguments | bound by parameter name; unknown names raise `kwargs_unknown` |
| User exceptions | `type` is the exception class name (`RangeError`), message unchanged |
| Protocol errors | always `type: "AxonInvokeError"`, message like `property_not_found: total` |
| Missing names | reading a property, calling a method or assigning to a method name fails explicitly |

## Distribution

```bash
dotnet publish -c Release -r linux-x64 --self-contained true -p:PublishSingleFile=true
```

The result is a self-contained single file — no .NET install needed on the user's machine.

## Troubleshooting

- `.NET not found`: `DOTNET_ROOT` points elsewhere. Check `dotnet --info` and point it at the SDK.
- Handshake never arrives: you used `dotnet run` (build logs on stdout) or the process exited early.
- `bad_argument`: a fraction was passed to an integer parameter, or the JSON type does not fit; the message names the parameter.
