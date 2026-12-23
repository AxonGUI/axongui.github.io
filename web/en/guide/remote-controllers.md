# Controllers in other languages (out of process)

Controllers do not have to live in the Python process. Write an ordinary child process in
Node, Go, C# or Rust, register it, and the frontend call site does not change
at all:

```js
await Axon.Echo.add(1, 2);        // same semantics as an in-process Python controller
Axon.Echo.total = 9;              // write a property
await Axon.Echo.total;            // read a property
```

## When to use it

| Situation | Suggestion |
| --- | --- |
| Simple logic, fast startup, shares Python state with the host | keep it an in-process Python controller; one process less to deploy |
| You already have a Node / Go service to expose to the page | out-of-process controller: wrap it in `serve()` / `axon.Serve()` |
| Heavy computation that would stall the host main thread | out of process: calls go over the async channel, the host main thread never waits |
| A controller crash must not take the host down | out of process: only in-flight calls fail, the next call restarts it |

Out of process is not the "better" option: an extra process means extra deployment and
debugging cost. Without one of the reasons above, keep the controller in Python.

## Supported SDKs

| Language | Entry point | Guide |
| --- | --- | --- |
| Node | `serve(controller)` / `serve(a, b)` | [Node controller](/en/guide/controllers/node) |
| Go | `axon.Serve(&Controller{})` / `Serve(&A{}, &B{})` | [Go controller](/en/guide/controllers/go) |
| C#/.NET | `Serve(a, b)` | [C# controller](/en/guide/controllers/csharp) |
| Rust | `axon::serve(vec![Box::new(Controller)])` | [Rust controller](/en/guide/controllers/rust) |

Node, Go, C#/.NET and Rust SDKs all ship. The protocol is language-agnostic: prove a new binding with
the same conformance suite (`npx axon-conformance`, from `axon-controller`) — 15 checks for a
single controller, 19 when several controllers share one process.

## Three steps

### 1. Write the controller

Copy one from the [Node](/en/guide/controllers/node) or [Go](/en/guide/controllers/go) page.
Two things are always true: the process serves over stdio, and its first line must be `hello`.

### 2. Register it

```python
from axon import AxonController, RemoteController

# first argument is the name the frontend sees; it must match the name the controller reports
# (by default the class name, "Echo")
AxonController.register(RemoteController("Echo", "node", ["echo.mjs"]))
```

For a Go controller, swap the command:

```python
AxonController.register(RemoteController("Echo", "go", ["-C", "/repo/sdk/go", "run", "./echo"]))
```

A compiled controller needs no toolchain — pass the binary path as the command:
`RemoteController("Echo", "./echo", [])`.

**Several controllers in one process** use `RemoteControllers`; the names come from the hello map:

```python
from axon import AxonController, RemoteControllers

AxonController.register(RemoteControllers("./multi", []))
```

Both forms accept the same options:

| Option | Default | Purpose |
| --- | --- | --- |
| `cwd` | the host's working directory | resolves a relative command/script; set it explicitly |
| `env` | the host's environment | add/override child environment, e.g. `PATH`, proxies |
| `timeout` | `10` seconds | startup handshake and each request |
| `auto_restart` | `True` | restart the process on the next call after a crash |

### 3. Call it

Nothing differs from an in-process controller — the three lines at the top are the whole story.

## Lifecycle and state

- A **single controller** is not started at registration: the first call spawns it, later calls
  reuse it. A **multi-controller process** handshakes during registration (the host needs the
  names up front) and then stays resident.
- The controller object lives in the child process, so **state survives between calls** (say, a
  running counter); it resets when the process restarts.
- Controllers in the same process **share a lifetime**: when the process exits, they all drop.
- On a crash, in-flight calls fail and the next call restarts the process; with
  `auto_restart=False` that call fails instead.
- A single request timing out fails only that request; the process is kept.

## Semantics

| Frontend | Child process |
| --- | --- |
| `Axon.Echo.add(1, 2)` | `add(1, 2)` |
| `Axon.Echo.add([1, 2])` / when kwargs are needed | `add(args, kwargs)` packed form |
| `await Axon.Echo.total` | property read `total` |
| `Axon.Echo.total = 9` | property write `total` |
| controller throws | `AxonRemoteError`, one-line `message`, remote traceback in `detail` |
| exceeds `timeout` | `AxonTimeoutError`, process kept |
| child process exits | in-flight calls fail; the next call restarts it |

Two things people get wrong:

- Property reads go through the async channel, so the Qt main thread never waits for a round trip.
- Calls to one controller may run **concurrently** (Node and Go both start a handler per line),
  so shared state inside the controller needs its own locking or queueing.

## SDKs by language

| Language | Several controllers in one process | `kwargs` | Conformance suite |
| --- | --- | --- | --- |
| [Node](/guide/controllers/node) | ✓ (`serve([a, b])`) | ✓ | 22 / 22 · 27 / 27 |
| [Go](/guide/controllers/go) | ✓ (`Serve(&A{}, &B{})`) | ✗ rejected explicitly (`kwargs_unsupported`) | same |
| [C#](/guide/controllers/csharp) | ✓ (`Serve(a, b)`) | ✓ | same |
| [Rust](/guide/controllers/rust) | ✓ (`serve(vec![…])`) | ✓ | same |

The suite (`sdk/node/conformance.mjs`) checks protocol shape: hello, methods/properties, error type,
`set` returning `null`, a 1 MiB payload, multi-controller routing and unknown controllers. A new binding
should be fully green there before it ships.

## Deployment prerequisites

Controllers are **child processes**, and the command runs on the machine that hosts the Python
app. So at least one of these has to be present there:

| Language | Needs on the user's machine | Recommendation |
| --- | --- | --- |
| Python (in process) | nothing (the host is Python) | — |
| Node | a `node` runtime, or an SEA single-file binary | require Node LTS; or build an SEA per the [Node page](/en/guide/controllers/node) and ship zero runtime deps |
| Go | the `go` toolchain (with `go run`) or a compiled binary | for production, `go build` a binary: zero runtime deps, faster startup |
| C# | the .NET runtime (or self-contained publish) | `dotnet publish` produces a folder; nothing to install on the user side |
| Rust | nothing (compiles to a binary) | ship the binary |

If the command is missing, the first call raises a plain `FileNotFoundError` naming the command
(e.g. `'node'`) — it does not fail silently. Startup timeout, a first line that is not `hello`,
and protocol incompatibility raise errors too, with both versions attached.

### Shipping inside a desktop client

The controller binary is yours to package; put it where the client can find it (commonly next to
the executable) and build an absolute path from the executable's directory — never rely on a
relative path, the client's working directory is not stable:

```python
import os, sys
from axon import AxonController, RemoteController

base = os.path.dirname(sys.executable)   # exe directory after a PyInstaller build
AxonController.register(RemoteController("Echo", os.path.join(base, "echo"), []))
```

## Protocol

The wire format has a single source of truth:
[`spec/controller.md`](https://github.com/AxonGUI/Axon/blob/main/spec/controller.md). One JSON
object per line over stdio; the controller first sends `hello` (protocol version plus a
methods/properties self-description), then answers `call` / `get` / `set` with `ok` / `error`.

- **stdout carries the protocol only** — log to stderr. One log line on stdout is a corrupt
  frame; the child's stderr goes straight to the host's stderr, so it shows up in the terminal
  or logs.
- The protocol version is independent of the package version and the host checks the major
  version; a mismatch fails at startup with both versions in the error.

## Current limits

- Only "Python host + external controller". Letting another language own the window (replacing
  PySide6) is out of scope.
- How it is attached depends on the host:

<HostTabs>
<template #pyside6>

Register it explicitly in the Python host: `AxonController.register(RemoteController(…))` (see the [host-side API](/en/api/python)).

</template>
<template #pywebview>

Register it explicitly in the Python host: `AxonController.register(RemoteController(…))` (see the [host-side API](/en/api/python)).

</template>
<template #tauri>

Attach one out-of-process controller with the `AXON_REMOTE="command args…"` environment variable (see the [host-side API](/en/api/python)).

</template>
<template #mygo>

Use the `AXON_REMOTE="command args…"` environment variable, or call `host.Kernel().SpawnRemote(command, args, env)` in your app.

</template>
</HostTabs>

- Every property read/write is a round trip; for hot small properties prefer one method call.
- Events (`AxonEvent`) are still published host-side (see [Events](/en/examples/event) for each host); subscribing from an external controller comes later.

## Troubleshooting

- Startup timeout: run the command by hand and make sure the first line is `hello`. The first
  `go run` compiles, so it can be slow — raise `timeout` or use a compiled binary.
- Name mismatch: the name in `hello` is the frontend's `Axon.<name>`; the first argument when registering on the host side must match it.
- Version mismatch: the error carries both versions; upgrade either the SDK or the host.
- To check the wire format: `npx axon-conformance node echo.mjs`
  (for Go add `AXON_CONFORMANCE_PROFILE=go` and use `go -C sdk/go run ./echo`). The suite does
  not need Qt; an SDK in any language that passes it counts as wired up.
