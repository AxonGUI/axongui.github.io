# Axon documentation

Source of https://axongui.github.io/. It lives outside the framework repo and consumes the **published**
`axon-gui` from npm — so what the docs describe is exactly what users install.

Two shapes, same bundle: in a plain browser it is a normal manual; inside the Rust/Tauri client
(`src-tauri/`, `npx @tauri-apps/cli@2 dev`) every example grows a "Run" button that really calls
the Rust host controller and prints both sides of the message flow.

```bash
cd web && npm install && npm run docs:build && cd ..
npm --prefix web run docs:dev          # manual only

# interactive (Rust toolchain + system WebView)
npx --yes @tauri-apps/cli@2 dev

# verify
uv run python scripts/verify_offline.py
npx --yes @tauri-apps/cli@2 build --no-bundle
AXON_VERIFY=1 AXON_VERIFY_JS=$PWD/scripts/verify_tauri.js ./src-tauri/target/release/axon-docs-client
```

MIT
