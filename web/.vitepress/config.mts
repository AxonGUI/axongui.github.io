import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitepress";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createHighlighter } from "shiki";
import { transformerTwoslash, rendererRich } from "@shikijs/twoslash";
import { fromHtml } from "hast-util-from-html";

// twoslash：给带 `// ^?` 查询的代码块生成「悬停看类型」的标记。
// VitePress 的 markdown.codeTransformers 在这条构建链上没有传进 highlight，
// 所以这里自己起一个 highlighter，只处理被标记了 `twoslash` 的块。
let twoslashHighlighter: Promise<any> | undefined;
function getTwoslashHighlighter() {
  twoslashHighlighter ??= createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: ["ts", "typescript", "js", "javascript", "python"],
  });
  return twoslashHighlighter;
}

// 文档示例里直接写 `Axon.DemoController.add(...)`。`Axon` 是运行时 Proxy，没有生成物时
// 它的静态类型就是 any（见 axon-gui 的 Axon.d.ts：AxonFacade = any）。这里把
// `axon-gui types` 从文档站真实控制器生成出来的签名表喂给 twoslash 的虚拟文件系统，
// 悬停就能看到真实签名（`add(a: number, b: number): Promise<number>`）。
// 生成命令见 package.json 的 `types` 脚本；文件不含代码，只有类型。
let axonGeneratedDts = "";
try {
  axonGeneratedDts = readFileSync(fileURLToPath(new URL("../axon.generated.d.ts", import.meta.url)), "utf8");
} catch {
  axonGeneratedDts = "";
}

// Python 代码块的悬停类型：由 web/scripts/py_hover.py 生成 web/.pyhover.json
// （纯静态分析 + 反射真实安装的 axon 包）。文件不存在时静默跳过，
// 这样没装 Node 端 Python 依赖的机器也能构建。
type PyHover = { line: number; start: number; end: number; text: string };
let pyHovers: Map<string, PyHover[]> = new Map();
try {
  const raw = readFileSync(fileURLToPath(new URL("../.pyhover.json", import.meta.url)), "utf8");
  pyHovers = new Map(Object.entries(JSON.parse(raw) as Record<string, PyHover[]>));
} catch {
  pyHovers = new Map();
}

function sha1(text: string) {
  return createHash("sha1").update(text).digest("hex");
}

/**
 * 把 Python 高亮结果里的 token 包成 twoslash 风格的悬停节点。
 * shiki 的 token 钩子按「行 + 字符偏移」回调，这里用累计长度还原列号。
 */

/** 把悬停框里的签名按 python 高亮，返回 hast 子节点。 */
async function highlightPopupCode(hl: any, text: string): Promise<any[]> {
  const lines = text.split("\n");
  const out: any[] = [];
  for (const [i, line] of lines.entries()) {
    if (i > 0) out.push({ type: "element", tagName: "br", properties: {}, children: [] });
    if (!line) continue;
    const hast = hl.codeToHast(line, {
      lang: "python",
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
      structure: "inline",
    });
    // structure:"inline" 时 hast.children 直接就是 token 的 span 列表；
    // classic 时才是 <pre><code>…</code></pre>。
    const nodes: any[] = hast?.children ?? [];
    const wrapper = nodes.find((n: any) => n.tagName === "code") ?? nodes[0]?.children?.find?.((n: any) => n.tagName === "code");
    out.push(...(wrapper?.children ?? nodes ?? [{ type: "text", value: line }]));
  }
  return out;
}

function pythonHoverTransformer(hovers: PyHover[], popupChildren: Map<string, any[]>) {
  const byLine = new Map<number, PyHover[]>();
  for (const h of hovers) {
    const list = byLine.get(h.line) ?? [];
    list.push(h);
    byLine.set(h.line, list);
  }

  const popup = (text: string, key: string) => ({
    type: "element",
    tagName: "span",
    properties: { class: "twoslash-popup-container" },
    children: [
      {
        type: "element",
        tagName: "code",
        properties: { class: "twoslash-popup-code" },
        children: popupChildren.get(key) ?? [{ type: "text", value: text }],
      },
    ],
  });

  // 按绝对列号切分一行的子节点：命中的片段包成 twoslash-hover
  function rewrite(nodes: any[], ranges: PyHover[], state: { col: number }): any[] {
    const out: any[] = [];
    for (const node of nodes) {
      if (node.type === "text") {
        const start = state.col;
        const end = start + node.value.length;
        state.col = end;
        let cursor = start;
        const parts = ranges
          .filter((r) => r.start >= cursor && r.end <= end)
          .sort((a, b) => a.start - b.start);
        if (!parts.length) {
          out.push(node);
          continue;
        }
        for (const r of parts) {
          if (r.start > cursor) out.push({ type: "text", value: node.value.slice(cursor - start, r.start - start) });
          out.push({
            type: "element",
            tagName: "span",
            properties: { class: "twoslash-hover" },
            children: [popup(r.text, `${r.line}:${r.start}:${r.end}`), { type: "text", value: node.value.slice(r.start - start, r.end - start) }],
          });
          cursor = r.end;
        }
        if (cursor < end) out.push({ type: "text", value: node.value.slice(cursor - start) });
        continue;
      }
      if (Array.isArray(node.children)) {
        node.children = rewrite(node.children, ranges, state);
      }
      if (node.type === "element" && /^(br)$/.test(node.tagName ?? "")) state.col += 0;
      out.push(node);
    }
    return out;
  }

  return {
    name: "axon-python-hover",
    pre(node: any) {
      const cls = (node.properties.class as string | undefined) ?? "";
      node.properties.class = cls ? `${cls} twoslash` : "twoslash";
      const code = node.children?.find((c: any) => c?.tagName === "code");
      if (!code) return;
      let line = -1;
      for (const child of code.children ?? []) {
        if (child?.type === "element" && String(child.properties?.class ?? "").includes("line")) {
          line += 1;
          const ranges = byLine.get(line);
          if (!ranges?.length) continue;
          child.children = rewrite(child.children ?? [], ranges, { col: 0 });
        }
      }
    },
  };
}

// GitHub Pages 的项目站点挂在 /<repo>/ 下, 本地/自托管又应该在根路径。
// 用 DOCS_BASE 环境变量切换, 免得为部署单独维护一份配置。
const base = process.env.DOCS_BASE || "/";

// 两种语言: 根路径中文, /en/ 英文。页面文件分别在 docs/web/ 与 docs/web/en/。
const sidebarZh = [
  {
    text: "开始",
    items: [
      { text: "什么是 Axon", link: "/guide/what-is-axon" },
      { text: "快速开始", link: "/guide/quickstart" },
      { text: "架构与消息流", link: "/guide/architecture" },
      { text: "类型补全", link: "/guide/type-generation" },
      { text: "MCP 工具", link: "/guide/mcp" },
      { text: "无边框窗口与自绘标题栏", link: "/guide/window-chrome" },
      { text: "宿主能力矩阵", link: "/guide/hosts" },
      { text: "白屏、崩溃与加载失败怎么查", link: "/guide/troubleshooting" },
    ],
  },
  {
    text: "可交互示例",
    items: [
      {
        text: "基础",
        collapsed: false,
        items: [
          { text: "调用宿主方法", link: "/examples/call" },
          { text: "读写宿主属性", link: "/examples/property" },
          { text: "从宿主调 JS", link: "/examples/py-to-js" },
          { text: "事件（两个方向）", link: "/examples/event" },
        ],
      },
      {
        text: "进阶",
        collapsed: false,
        items: [
          { text: "跨端键值（Store）", link: "/examples/store" },
          { text: "魔法窗口（调 Qt UI）", link: "/examples/magicgui" },
          { text: "广播（发往所有窗口）", link: "/examples/broadcast" },
          { text: "跨窗口交互", link: "/examples/multi-window" },
          { text: "大块数据（文件 / 二进制）", link: "/examples/assets" },
        ],
      },
    ],
  },
  {
    text: "多语言控制器",
    items: [
      { text: "概览（stdio 协议）", link: "/guide/remote-controllers" },
      { text: "Node", link: "/guide/controllers/node" },
      { text: "Go", link: "/guide/controllers/go" },
      { text: "C# / .NET", link: "/guide/controllers/csharp" },
      { text: "Rust", link: "/guide/controllers/rust" },
    ],
  },
  {
    text: "示例工程",
    items: [
      { text: "本说明书（第一个示例工程）", link: "/projects/docs-site" },
      { text: "双模式（有后端 / 没后端）", link: "/projects/dual-mode" },
    ],
  },
  {
    text: "API",
    items: [
      { text: "网页侧（JavaScript）", link: "/api/javascript" },
      { text: "宿主侧（Python / Rust）", link: "/api/python" },
    ],
  },
  {
    text: "附录",
    items: [
      { text: "接口验证记录", link: "/notes/verified" },
      { text: "已知坑与修复", link: "/notes/pitfalls" },
    ],
  },

];

const sidebarEn = [
  {
    text: "Getting started",
    items: [
      { text: "What is Axon", link: "/en/guide/what-is-axon" },
      { text: "Quickstart", link: "/en/guide/quickstart" },
      { text: "Architecture & message flow", link: "/en/guide/architecture" },
      { text: "Type generation", link: "/en/guide/type-generation" },
      { text: "MCP tools", link: "/en/guide/mcp" },
      { text: "Frameless window & custom title bar", link: "/en/guide/window-chrome" },
      { text: "Host capabilities", link: "/en/guide/hosts" },
      { text: "Blank window, crashes & load failures", link: "/en/guide/troubleshooting" },
    ],
  },
  {
    text: "Live examples",
    items: [
      { text: "Calling the host", link: "/en/examples/call" },
      { text: "Reading & writing properties", link: "/en/examples/property" },
      { text: "Calling JS from the host", link: "/en/examples/py-to-js" },
      { text: "Events", link: "/en/examples/event" },
      { text: "Cross-side store", link: "/en/examples/store" },
      { text: "Magic window (Qt UI)", link: "/en/examples/magicgui" },
      { text: "Broadcast (all windows)", link: "/en/examples/broadcast" },
      { text: "Cross-window interaction", link: "/en/examples/multi-window" },
      { text: "Big data (files / binary)", link: "/en/examples/assets" },
    ],
  },
  {
    text: "Controllers in other languages",
    items: [
      { text: "Overview (stdio protocol)", link: "/en/guide/remote-controllers" },
      { text: "Node", link: "/en/guide/controllers/node" },
      { text: "Go", link: "/en/guide/controllers/go" },
      { text: "C# / .NET", link: "/en/guide/controllers/csharp" },
      { text: "Rust", link: "/en/guide/controllers/rust" },
    ],
  },
  {
    text: "API",
    items: [
      { text: "Web side (JavaScript)", link: "/en/api/javascript" },
      { text: "Host side (Python / Rust)", link: "/en/api/python" },
    ],
  },
  {
    text: "Appendix",
    items: [
      { text: "Verification records", link: "/en/notes/verified" },
      { text: "Known pitfalls", link: "/en/notes/pitfalls" },
    ],
  },
  {
    text: "Example projects",
    items: [
      { text: "This documentation site", link: "/en/projects/docs-site" },
      { text: "Dual mode (with / without backend)", link: "/en/projects/dual-mode" },
    ],
  },
];

export default defineConfig({
  base,
  title: "Axon",
  cleanUrls: true,
  // 每页底部显示「最后更新」：取 git 提交时间, CI 里 checkout 需要 fetch-depth: 0
  lastUpdated: true,
  head: [["link", { rel: "icon", href: `${base}favicon.svg` }]],
  locales: {
    root: {
      label: "简体中文",
      lang: "zh-CN",
      description: "用宿主代码（Python / Rust）写后端、用 Web 写界面的混合桌面框架",
      themeConfig: {
        // 统一的项目标记: 与 exe/窗口图标、模板页 favicon 同一个母版 assets/axon-mark.svg
        logo: "/favicon.svg",
        siteTitle: "Axon",
        nav: [
          { text: "首页", link: "/" },
          { text: "指南", link: "/guide/quickstart" },
          { text: "可交互示例", link: "/examples/call" },
          { text: "API", link: "/api/javascript" },
        ],
        socialLinks: [
          { icon: "github", link: "https://github.com/AxonGUI/Axon", ariaLabel: "GitHub 仓库" },
        ],
        sidebar: sidebarZh,
        outline: { label: "本页目录", level: [2, 3] },
        docFooter: { prev: "上一页", next: "下一页" },
        darkModeSwitchLabel: "主题",
        sidebarMenuLabel: "目录",
        returnToTopLabel: "回到顶部",
        lastUpdated: { text: "最后更新" },
        editLink: {
          pattern: "https://github.com/AxonGUI/Axon/edit/main/docs/web/:path",
          text: "在 GitHub 上编辑此页",
        },
        search: { provider: "local" },
      },
    },
    en: {
      label: "English",
      lang: "en-US",
      link: "/en/",
      description: "Write the backend in Python or Rust, the interface in HTML/CSS/JS.",
      themeConfig: {
        logo: "/favicon.svg",
        siteTitle: "Axon",
        nav: [
          { text: "Home", link: "/en/" },
          { text: "Guide", link: "/en/guide/quickstart" },
          { text: "Live examples", link: "/en/examples/call" },
          { text: "API", link: "/en/api/javascript" },
        ],
        socialLinks: [
          { icon: "github", link: "https://github.com/AxonGUI/Axon", ariaLabel: "GitHub repository" },
        ],
        sidebar: sidebarEn,
        outline: { label: "On this page", level: [2, 3] },
        docFooter: { prev: "Previous", next: "Next" },
        darkModeSwitchLabel: "Appearance",
        sidebarMenuLabel: "Menu",
        returnToTopLabel: "Return to top",
        lastUpdated: { text: "Last updated" },
        editLink: {
          pattern: "https://github.com/AxonGUI/Axon/edit/main/docs/web/:path",
          text: "Edit this page on GitHub",
        },
        search: { provider: "local" },
      },
    },
  },
  markdown: {
    // 这里做两件 VitePress 2.0.0-alpha.21 下走不通的事：
    //   1. 代码块文件名栏（```` ```ts [app.ts] ````）—— alpha.21 的 preWrapper 会先把方括号删掉，
    //      挂在 md.renderer.rules.fence 上的钩子拿不到；改成渲染前改源码、渲染后拼回来。
    //   2. twoslash 类型悬停（带 `twoslash` 标记 + `// ^?` 查询）—— markdown.codeTransformers
    //      在这条链上没有生效，自己在渲染前用 shiki + twoslash 生成好 HTML 再塞回去。
    async config(md: any) {
      const esc = (v: string) =>
        v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

      const FENCE = /^(`{3,})\s*(.*)$/;
      // `data-title` 给 VitePress 的 `::: code-group` 认标签用（它从 html_block 的 data-title 取 tab 名）；
      // 组内第一块若由我们自己渲染也要带 `active`，不然淡入的是隐藏块。
      const SLOT = (i: number, title?: string) =>
        `<div data-axon-slot="${i}"${title ? ` data-title="${esc(title)}"` : ""}></div>`;

      // 自己渲染的块要补回 VitePress 的代码块容器（背景、圆角、语言标签、复制按钮都挂在它上面）
      const wrapBlock = (lang: string, html: string, extraClass = "") =>
        `<div class="language-${lang}${extraClass}" dir="ltr"><button title="Copy code" data-copied="Copied" class="copy"></button><span class="lang">${lang}</span>${html}</div>`;

      async function prepare(src: string) {
        const lines = src.split("\n");
        const out: string[] = [];
        const slots: { marker: string; html: string }[] = [];
        let inGroup = false;
        let groupTookActive = false;
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i]!;
          if (/^:::\s*code-group\s*$/.test(line.trim())) {
            inGroup = true;
            groupTookActive = false;
            out.push(line);
            continue;
          }
          if (inGroup && /^:::\s*$/.test(line.trim())) {
            inGroup = false;
            out.push(line);
            continue;
          }

          const m = FENCE.exec(line);
          if (!m) {
            out.push(line);
            continue;
          }
          const fence = m[1]!;
          const info = m[2]!.trim();
          const body: string[] = [];
          let j = i + 1;
          for (; j < lines.length; j++) {
            const l = lines[j]!;
            if (l.trim().startsWith(fence) && l.trim().replace(/`+$/, "") === "") break;
            body.push(l);
          }
          const code = body.join("\n");
          i = j;

          const label = /\[([^\]]+)\]\s*$/.exec(info)?.[1];
          const bracket = inGroup ? null : label;
          if (bracket) {
            // 前后留空行：CommonMark 的 HTML block 在空行处结束，
            // 否则下一行的 ``` 会被吞进 HTML block 里（Vue 会当作真标签解析）。
            out.push("", `<div class="axon-file">${esc(bracket)}</div>`, "");
          }
          const twoslash = /\btwoslash\b/.test(info);
          const lang = (/^([a-zA-Z0-9+#-]+)/.exec(info)?.[1] ?? "text").toLowerCase();
          const pushSlot = (html: string, slotLang: string) => {
            const active = inGroup && !groupTookActive;
            if (inGroup) groupTookActive = true;
            const marker = SLOT(slots.length, inGroup ? label : undefined);
            slots.push({ marker, html: wrapBlock(slotLang, html, active ? " active" : "") });
            out.push("", marker, "");
          };
          if (/^(python|py)\b/.test(info)) {
            const hovers = pyHovers.get(sha1(code.replace(/\s+$/, "")));
            if (hovers?.length) {
              try {
                const html = await renderPythonHoverBlock(code, hovers);
                pushSlot(html, lang === "py" ? "python" : lang);
                continue;
              } catch (err) {
                console.warn("[pyhover] 渲染失败，回退普通代码块:", (err as Error).message);
              }
            }
          }
          if (!twoslash) {
            if (inGroup) {
              // 组内的 `[标签]` 留给 VitePress：它从 fence info 里提取 tab 名并给第一块加 active。
              out.push(line, ...body, fence);
            } else {
              // fence 与 info 之间不插空格：VitePress 的 extractLang 用 /^[a-zA-Z0-9-_]+/
              // 直接匹配 info，info 前面多一个空格会认不出语言（lang 变成空、tab 变 txt）。
              out.push(fence + info.replace(/\s*\[[^\]]+\]\s*$/, ""));
              out.push(...body, fence);
            }
            continue;
          }
          if (twoslash || /\btwoslash\b/.test(info)) {
            const html = await renderTwoslashBlock(code);
            pushSlot(html, lang);
            continue;
          }
          out.push(line, ...body, fence);
        }
        return { src: out.join("\n"), slots };
      }

      async function renderPythonHoverBlock(code: string, hovers: PyHover[]) {
        const hl = await getTwoslashHighlighter();
        // 悬停框里的那行签名也要像代码一样着色，否则纯白文字。
        const popupChildren = new Map<string, any[]>();
        for (const h of hovers) {
          const key = `${h.line}:${h.start}:${h.end}`;
          if (popupChildren.has(key)) continue;
          popupChildren.set(key, await highlightPopupCode(hl, h.text));
        }
        return hl.codeToHtml(code, {
          lang: "python",
          themes: { light: "github-light", dark: "github-dark" },
          defaultColor: false,
          transformers: [pythonHoverTransformer(hovers, popupChildren)],
        });
      }


// JSDoc 里的说明文字是 Markdown（`**粗体**`、反引号、链接），转成 hast 才能在浮层里渲染。
// Markdown → HTML 用 VitePress 自己的 markdown-it（官方管线）；HTML → hast 用
// hast-util-from-html（unified 生态的标准解析器，shiki/twoslash 自己也在用）。
//
// 这里只做一件额外的事：丢掉注释节点。VitePress 2 的 markdown-it-async 渲染链
// 会为异步高亮插入 `<!--::markdown-it-async::<id>::-->` 占位注释——页面渲染时由
// renderAsync 回填，而我们的悬停说明是在 twoslash 的同步钩子里渲染的（渲染器钩子
// 是同步签名），拿到的就是带占位的中间结果。注释在 hast 里是独立的 comment 节点，
// 不渲染成可见文本；过滤掉即可，代码正文本来就在 <code> 里，不受影响。
function htmlToHast(html: string): any[] {
  const root: any = fromHtml(html, { fragment: true });
  return (root.children as any[]).filter((node) => node.type !== "comment");
}

      async function renderTwoslashBlock(code: string) {
        const hl = await getTwoslashHighlighter();
        return hl.codeToHtml(code, {
          lang: "ts",
          themes: { light: "github-light", dark: "github-dark" },
          defaultColor: false,
          transformers: [
            transformerTwoslash({
              explicitTrigger: false,
              throws: false,
              twoslashOptions: axonGeneratedDts
                ? { extraFiles: { "axon.generated.d.ts": axonGeneratedDts } }
                : undefined,
              // 用富文本渲染器：浮层内容直接内联进 HTML，不依赖 floating-vue 的运行时插槽
              renderer: rendererRich({
                // 说明文字按 Markdown 渲染（默认是原样输出，`**x**` 会显示成星号）
                // 说明文字是 Markdown：有序/无序列表、代码围栏都要支持，用块级渲染
                renderMarkdown: (text: string) => htmlToHast(md.render(text)),
                renderMarkdownInline: (text: string) => htmlToHast(md.renderInline(text)),
              }),
            }),
          ],
        });
      }

      const render = md.render.bind(md);
      const renderAsync = md.renderAsync?.bind(md);

      if (renderAsync) {
        md.renderAsync = async (src: string, env: any) => {
          const { src: next, slots } = await prepare(src);
          let html = await renderAsync(next, env);
          for (const { marker, html: block } of slots) {
            html = html.replace(marker, block);
          }
          return html;
        };
      }
      md.render = (src: string, env: any) => {
        // 同步渲染（摘要、SSR 里的个别入口）不支持 twoslash，只处理文件名栏
        const { src: next } = { src };
        return render(next, env);
      };
    },
  },
  vite: {
    // 文档站消费的 axon-gui 就是 npm 上的发布版 —— 跟用户装到的完全一致。
    optimizeDeps: {
      include: ["qwebchannel/qwebchannel.js", "promise-retry", "uuid"],
    },
  },
});
