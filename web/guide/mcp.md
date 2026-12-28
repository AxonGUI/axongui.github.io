# 把控制器方法暴露为 MCP 工具

Axon 控制器里的方法加一个 `@tool`，就能通过可选的 `axon-gui-mcp` 包暴露给支持
[Model Context Protocol](https://modelcontextprotocol.io/) 的客户端（Claude Desktop、IDE 等）。
工具 id、参数 JSON Schema、描述与只读/危险注解都从方法签名和类型注解推导，不用再维护一份 schema。

```bash
pip install "axon-gui[qt]" axon-gui-mcp
```

```python
from axon import tool

class Files:
    @tool(id="files.read_text", group="files", read_only=True, timeout_ms=10_000)
    def read_text(self, path: str, limit: int = 200) -> str:
        """Read a UTF-8 text file."""
        with open(path, encoding="utf-8") as f:
            return f.read(limit)
```

启动服务（stdio 默认，适合桌面 MCP 客户端；也可以 `--transport http` 走本地回环 HTTP）：

```bash
axon-gui-mcp --app myapp:Files --transport stdio
axon-gui-mcp --app myapp:make_registry --transport http --port 8765
```

`--app` 可以是控制器实例、控制器类、`ToolRegistry`、返回它们的函数，或控制器列表。
`--groups files` / `--tools files.read_text` 可以只暴露部分工具。

## 不暴露控制器的全部方法

只有标了 `@tool` 的方法才会出现在 `tools/list` 里。`@tool` 的可选参数：

| 参数 | 作用 |
| --- | --- |
| `id` | 工具 id（默认 `controller.method`） |
| `description` | 工具描述（默认取 docstring） |
| `group` | 分组，供 `--groups` / `ToolRegistry.list_tools` 过滤 |
| `read_only` / `destructive` / `idempotent` / `open_world` | MCP 注解提示 |
| `dangerous` | 默认拒绝；确需开放时显式传 `--dangerous-policy allow` |
| `timeout_ms` | 单次调用超时（默认 30 秒） |

参数类型支持基础类型、`list` / `dict` / `set` / `tuple`、`Optional` / `Union` / `Literal` /
`Enum` 与 `dataclass`。加一个 `ctx: ToolCallContext` 参数就能上报进度、响应取消；该参数不会出现在
工具参数里：

```python
from axon import tool, ToolCallContext, ToolResult

class Jobs:
    @tool(id="jobs.run", group="jobs")
    def run(self, name: str, ctx: ToolCallContext) -> ToolResult:
        ctx.report_progress(0.5, "working")
        return ToolResult(text="done", structured={"job": name})
```

返回 `ToolResult` 时，`structured` 会成为 MCP 的 `structuredContent`；普通返回值自动转成文本
（`dict` / `list` 还会附带结构化结果）。

## HTTP 模式的安全默认值

- 默认只绑定 `127.0.0.1`；对外监听需要显式 `--host 0.0.0.0`（不建议）。
- 强制 Bearer token；`--token-file` 指定的文件不存在时会生成新 token 并以 0600 写入，
  只打印路径，不打印 token。
- `dangerous=True` 的工具默认返回拒绝；`--dangerous-policy confirm` 需要提供确认回调（CLI 不支持交互确认，按拒绝处理）。
- `--audit-log <path>` 可把每次调用写成一行 JSON（0600，敏感字段脱敏）。

MCP 适配层只依赖 `axon.tools`，不依赖 PySide6，也不改变控制器与页面之间的消息协议。
