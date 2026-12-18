/**
 * Tauri 客户端（Rust 宿主）的可交互示例验收脚本。
 *
 * 宿主以 `AXON_VERIFY=1 AXON_VERIFY_JS=<本文件>` 启动时，会在每次页面加载后先注入本文件，
 * 再轮询 `window.__axonVerify()`；返回值交回 `axon_verify_done`，宿主打印 VERIFY PASS/FAIL 并退出。
 *
 * 逻辑与 `scripts/verify_docs.py`（Qt 客户端）一致：逐页点 `.try-it__run`，读回消息流，
 * 断言每张卡片至少两条消息、只有 timeout/error 示例允许 error、客户端里没有下载引导。
 * 另有宿主门控断言：Tauri 里没有 Qt，魔法窗口页的「运行」按钮不该出现。
 * 页面之间走 VitePress 的 SPA 导航（点侧栏链接），不整页刷新。
 *
 * 返回值约定：宿主把 `__axonVerify()` 的返回值当真值判断（真 → exit 0），所以这里返回
 * boolean；完整结果通过 `axon_verify_progress` 打到 stdout（REC result {...}）。
 */
(() => {
  const EXPECT_ERROR = new Set(["timeout", "error"]);
  const PAGES = [
    "examples/call",
    "examples/property",
    "examples/py-to-js",
    "examples/event",
    "examples/store",
    "examples/broadcast",
    "examples/assets",
    "examples/multi-window",
    "en/examples/call",
    "en/examples/assets",
    "en/examples/multi-window",
    "en/examples/event",
  ];

  // 只有主窗口跑整套验收；其它窗口（跨窗口示例开出来的 charts）让宿主轮询一直挂着。
  const webName = (window.__axonHostEnv && window.__axonHostEnv.web_name) || "";
  if (webName !== "AxonDocs") {
    window.__axonVerify = () => new Promise(() => {});
    return;
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function waitFor(fn, ms, label) {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < ms) {
      try {
        const value = fn();
        if (value) return value;
      } catch (error) {
        last = error;
      }
      await sleep(100);
    }
    throw new Error("等待超时: " + label + (last ? " (" + last + ")" : ""));
  }

  async function go(path, expectCard = true) {
    const want = "/" + path;
    const active = () =>
      document.querySelector('.VPSidebarItem.is-active a[href="' + want + '"]');
    const link = document.querySelector('.VPSidebar a[href="' + want + '"]');
    if (link) {
      link.click();
    } else {
      history.pushState({ scrollPosition: 0 }, "", want);
      window.dispatchEvent(
        new PopStateEvent("popstate", { state: { scrollPosition: 0 } }),
      );
    }
    await waitFor(
      () => {
        let p = location.pathname;
        if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
        const onPage = p === want || p === want + ".html";
        return onPage && active() && (!expectCard || document.querySelector(".try-it"));
      },
      25000,
      "page " + path,
    );
    await sleep(200);
  }

  async function runPage() {
    const cards = [...document.querySelectorAll(".try-it")];
    const out = [];
    for (const card of cards) {
      const id = card.dataset.demoId || "?";
      const btn = card.querySelector(".try-it__run");
      if (!btn) {
        out.push({ id, skipped: "no-button" });
        continue;
      }
      if (btn.disabled) {
        out.push({ id, skipped: "disabled" });
        continue;
      }
      btn.click();
      const t0 = Date.now();
      while (Date.now() - t0 < 25000) {
        await sleep(100);
        if (!btn.disabled) break;
      }
      await sleep(300);
      const entries = [...card.querySelectorAll(".entry")].map((e) => ({
        kind: (e.className.match(/entry--(\w+)/) || [, "?"])[1],
        title: ((e.querySelector(".entry__title") || {}).textContent || "").trim(),
        detail: ((e.querySelector(".entry__detail") || {}).textContent || "").trim(),
        result: ((e.querySelector(".entry__json--result") || {}).textContent || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 200),
      }));
      const summary = (
        (card.querySelector(".live-demo__summary-out") || {}).textContent || ""
      ).trim();
      out.push({ id, entries, summary });
    }
    return out;
  }

  async function closeExtraWindows() {
    const invoke = window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke;
    if (!invoke) return;
    try {
      await invoke("axon_window_control", { label: "charts", op: "close" });
    } catch {
      /* 没有 charts 窗口就算了 */
    }
    await sleep(300);
  }

  window.__axonVerify = async () => {
    await waitFor(
      () => window.__axonDocs && window.__axonDocs.connected === true,
      30000,
      "handshake",
    );
    const failures = [];
    const pages = {};
    for (const path of PAGES) {
      try {
        await go(path);
        await waitFor(
          () => window.__axonDocs && window.__axonDocs.connected === true,
          15000,
          "connected " + path,
        );
        const bars = document.querySelectorAll(".axon-download").length;
        if (bars !== 0) {
          failures.push(path + ": 客户端里不该出现下载引导 (.axon-download=" + bars + ")");
        }
        const out = await runPage();
        const demos = [];
        for (const demo of out) {
          const entries = demo.entries || [];
          const problems = [];
          if (demo.skipped) problems.push("跳过（" + demo.skipped + "）");
          if (entries.length < 2) problems.push("消息流只有 " + entries.length + " 条");
          const errors = entries.filter((e) => e.kind === "error");
          if (errors.length && !EXPECT_ERROR.has(demo.id)) {
            problems.push(
              "出现意外异常: " + (errors[0].detail || errors[0].title || "").slice(0, 160),
            );
          }
          if (EXPECT_ERROR.has(demo.id) && !errors.length) {
            problems.push("预期失败但成功返回");
          }
          demos.push({
            id: demo.id,
            ok: problems.length === 0,
            problems,
            steps: entries.map((e) => e.kind),
            summary: demo.summary || "",
          });
          if (problems.length) {
            failures.push(path + "#" + demo.id + ": " + problems.join("；"));
          }
        }
        pages[path] = { demos };
        if (path.endsWith("multi-window")) await closeExtraWindows();
      } catch (error) {
        failures.push(path + ": " + String((error && error.stack) || error));
        pages[path] = { error: String(error) };
        await closeExtraWindows();
      }
    }
    // 宿主门控：Tauri 里没有 Qt，魔法窗口示例的运行按钮不该出现（Qt 宿主才有）
    try {
      await go("examples/magicgui", false);
      await sleep(300);
      const cards = document.querySelectorAll(".try-it").length;
      if (cards !== 0) {
        failures.push("examples/magicgui: Tauri 宿主不该显示 Qt 专属示例（.try-it=" + cards + "）");
      }
      pages["examples/magicgui"] = { gated: cards === 0 };
    } catch (error) {
      failures.push("examples/magicgui: " + String((error && error.stack) || error));
      pages["examples/magicgui"] = { error: String(error) };
    }
    const result = { ok: failures.length === 0, pages, failures };
    try {
      await window.__TAURI__.core.invoke("axon_verify_progress", { name: "result", ok: result });
    } catch {
      /* 宿主没有这个命令时不影响结论 */
    }
    return result.ok;
  };
})();
