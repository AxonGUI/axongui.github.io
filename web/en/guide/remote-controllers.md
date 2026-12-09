# Controllers in other languages (out of process)

Controllers do not have to live in the Python process. Write an ordinary child process in
Node, Go, C# or Rust, register it, and the frontend call site does not change at all:

```js
await Axon.Echo.add(1, 2);        // same semantics as an in-process Python controller
Axon.Echo.total = 9;              // write a property
await Axon.Echo.total;            // read a property
```

## Supported SDKs

| Language | Entry point | Guide |
| --- | --- | --- |
| Node | `serve(controller)` / `serve(a, b)` | [Node controller](/en/guide/controllers/node) |
| Go | `axon.Serve(&Controller{})` / `Serve(&A{}, &B{})` | [Go controller](/en/guide/controllers/go) |

C#/.NET and Rust SDKs are planned. The protocol is language-agnostic: whatever language you
wire up first, prove it with the same conformance suite (`npx axon-conformance`, from `axon-controller`).

## Deployment prerequisites

Controllers are **child processes**, and the command runs on the machine that hosts the Python
app. So at least one of these has to be present there:

| Language | Needs on the user's machine | Recommendation |
| --- | --- | --- |
| Python (in process) | nothing (the host is Python) | — |
| Node | a `node` runtime | require Node LTS; if you ship the app, either document it or bundle node |
| Go | the `go` toolchain (with `go run`) or a compiled binary | for production, `go build` a binary: zero runtime deps, faster startup |
| C# / Rust (planned) | the .NET runtime / nothing (Rust compiles to a binary) | same as Go: prefer self-contained publishing |

If the command is missing, the first call raises a plain `FileNotFoundError` naming the command
(e.g. `'node'`) — it does not fail silently. Startup timeout, a first line that is not `hello`,
and protocol-version mismatch all raise errors too, with both versions attached.

## Three steps

### 1. Write the controller

Copy one from the [Node](/en/guide/controllers/node) or [Go](/en/guide/controllers/go) page.
Two things are always true: the process serves over stdio, and its first line must be `hello`.

### 2. Register it

```python
from axon import AxonController, RemoteController

AxonController.register(
    RemoteController("Echo", "node", ["echo.mjs"]),
    id="Echo",
)
```

For a Go controller, swap the kind and the command:

```python
AxonController.register(
    RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]),
    id="Echo",
)
```

A compiled controller needs no toolchain — pass the binary path as the command:
`RemoteController("Echo", "./echo", [])`.

Registration does not start the process: it is spawned on the first call and reused afterwards.
If it exits unexpectedly, the next call starts it again.

### 3. Call it

Nothing differs from an in-process controller — the three lines above are the whole story.

## Semantics

| Frontend | Child process |
| --- | --- |
| `Axon.Echo.add(1, 2)` | `add(1, 2)` |
| `Axon.Echo.add([1, 2])` / when kwargs are needed | `add(args, kwargs)` packed form |
| `await Axon.Echo.total` | property read `total` |
| `Axon.Echo.total = 9` | property write `total` |
| controller throws | `AxonRemoteError`, one-line `message`, remote traceback in `detail` |
| exceeds `timeout` (10s default) | `AxonTimeoutError`, process kept |
| child process exits | in-flight calls fail; the next call restarts it |

Property reads go through the async channel, so the Qt main thread never waits for a round trip.

## Protocol

The wire format has a single source of truth: `spec/controller-v1.md`. One JSON object per line
over stdio; the controller first sends `hello` (protocol version plus a methods/properties
self-description), then answers `call` / `get` / `set` with `ok` / `error`.

Two easy mistakes:

- **stdout carries the protocol only** — log to stderr. One log line on stdout is a corrupt frame.
- The protocol version is independent of the package version. The host only accepts controllers
  with the same major version and reports both versions when they differ.

## Limits (v1)

- Only "Python host + external controller". Letting another language own the window (replacing
  PySide6) is out of scope for this version.
- Every property read/write is a round trip; for hot small properties prefer one method call.
- Events (`AxonEvent`) are Python-side publishing only for now; subscribing from an external
  controller comes later.

## Troubleshooting

- Startup timeout: run the command by hand and make sure the first line is `hello`.
- Version mismatch: the error carries both versions; upgrade either the SDK or the host.
- To check the wire format: `npx axon-conformance node echo.mjs`
  (for Go add `AXON_CONFORMANCE_PROFILE=go` and use `go -C sdk/go run ./echo`). The suite does
  not need Qt; an SDK in any language that passes it counts as wired up.
