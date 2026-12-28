# Expose controller methods as MCP tools

Add `@tool` to a method on an Axon controller, and the optional `axon-gui-mcp` package can expose it
to [Model Context Protocol](https://modelcontextprotocol.io/) clients (Claude Desktop, IDEs, …).
The tool id, input JSON Schema, description and read-only/dangerous annotations are derived from the
method signature and type hints — there is no second schema to maintain.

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

Start the server (stdio by default for desktop MCP clients; `--transport http` serves a local loopback
HTTP endpoint):

```bash
axon-gui-mcp --app myapp:Files --transport stdio
axon-gui-mcp --app myapp:make_registry --transport http --port 8765
```

`--app` accepts a controller instance, controller class, `ToolRegistry`, a factory returning any of
those, or a list of controllers. Use `--groups files` / `--tools files.read_text` to expose only part
of the surface.

## Only `@tool` methods are exposed

Methods without `@tool` never appear in `tools/list`. Optional `@tool` arguments:

| Argument | Meaning |
| --- | --- |
| `id` | Tool id (defaults to `controller.method`) |
| `description` | Tool description (defaults to the docstring) |
| `group` | Group name for `--groups` / `ToolRegistry.list_tools` filtering |
| `read_only` / `destructive` / `idempotent` / `open_world` | MCP annotation hints |
| `dangerous` | Denied by default; opt in with `--dangerous-policy allow` |
| `timeout_ms` | Per-call timeout (default 30 s) |

Supported parameter types: primitives, `list` / `dict` / `set` / `tuple`, `Optional` / `Union` /
`Literal` / `Enum` and `dataclass`. A `ctx: ToolCallContext` parameter receives progress and
cancellation hooks and is hidden from the tool input schema:

```python
from axon import tool, ToolCallContext, ToolResult

class Jobs:
    @tool(id="jobs.run", group="jobs")
    def run(self, name: str, ctx: ToolCallContext) -> ToolResult:
        ctx.report_progress(0.5, "working")
        return ToolResult(text="done", structured={"job": name})
```

Returning `ToolResult` puts `structured` into MCP `structuredContent`; plain return values are
converted to text (objects and lists also carry structured content).

## Secure defaults for HTTP

- Binds `127.0.0.1` by default; exposing it requires an explicit `--host 0.0.0.0` (not recommended).
- Requires a Bearer token. When the `--token-file` path does not exist, a token is generated and
  written with mode 0600; only its path is printed, never the token.
- `dangerous=True` tools are denied by default; `--dangerous-policy confirm` needs a confirmation
  callback (the CLI has no interactive prompt, so it denies).
- `--audit-log <path>` writes one JSON line per call (mode 0600, sensitive fields redacted).

The adapter only depends on `axon.tools`, not on PySide6, and does not change the controller/web
message protocol.
