import { ref } from "vue";
import { currentLang, stringsFor } from "./i18n";

/**
 * 文档站的 Axon 运行时状态。
 *
 * 同一份页面既可以在普通浏览器里当纯说明书（AxonInit 返回 connected:false），
 * 也可以在宿主窗口里当可交互示例（通道连通后按钮可直接调宿主）。
 */
export type LogKind = "js2py" | "py2js" | "event" | "info" | "error";

export interface LogEntry {
  kind: LogKind;
  title: string;
  detail?: string;
  payload?: unknown;
  result?: unknown;
  ms?: number;
}

export const connected = ref(false);
/**
 * 当前连上的宿主类型：qt（PySide6）/ pywebview / tauri / mygo；纯网页（没有宿主）时是 web。
 * 由传输层的名字判定 —— 宿主专属的示例（如魔法窗口）据此决定是否显示运行按钮。
 */
export type HostKind = "qt" | "pywebview" | "tauri" | "mygo" | "web";
export const hostKind = ref<HostKind>("web");
export const initializing = ref(true);
export const statusDetail = ref(stringsFor(currentLang()).probing);
export const logs = ref<LogEntry[]>([]);

/** 别的窗口调到我这里的记录（跨窗口示例用它做「两边一起显示」） */
export interface InboundEntry {
  at: string;
  kind: "call" | "event";
  text: string;
}
export const inbound = ref<InboundEntry[]>([]);

function pushInbound(kind: "call" | "event", text: string) {
  inbound.value = [
    { at: new Date().toLocaleTimeString("zh-CN", { hour12: false }), kind, text },
    ...inbound.value,
  ].slice(0, 12);
}

let libModule: any = null;
let initPromise: Promise<boolean> | null = null;
let activeSink: ((entry: LogEntry) => void) | null = null;

export function setActiveSink(sink: ((entry: LogEntry) => void) | null) {
  activeSink = sink;
}

export function pushLog(entry: LogEntry) {
  logs.value = [...logs.value, entry].slice(-80);
  activeSink?.(entry);
}

export function clearLogs() {
  logs.value = [];
}

/** 页面里替宿主端准备的一个 JS 控制器，用来演示 宿主 → JS 方向。 */
function createDocsJsController() {
  return {
    value: 7,
    mirror(payload: unknown) {
      pushLog({
        kind: "py2js",
        title: stringsFor(currentLang()).mirrorCalled,
        payload,
      });
      return { mirrored: payload, at: new Date().toISOString() };
    },
    async sleepEcho(payload: unknown, ms: number) {
      pushLog({
        kind: "py2js",
        title: stringsFor(currentLang()).sleepEchoCalled,
        payload: { payload, ms },
      });
      await new Promise((resolve) => setTimeout(resolve, Math.min(Number(ms) || 0, 5000)));
      return `slept ${ms}ms`;
    },
    note(text: unknown) {
      const strings = stringsFor(currentLang());
      pushInbound("call", String(text));
      pushLog({ kind: "py2js", title: strings.noteCalled, payload: text });
      return strings.noteReply(String(text));
    },
  };
}

export async function getAxonLib(): Promise<any> {
  if (!libModule) {
    libModule = await import("axon-gui");
    libModule.AxonController.register("DocsJS", createDocsJsController());
    // 跨窗口事件：别的窗口 AxonCross.emit("demo:cross", …) 打过来时记一条
    libModule.AxonEvent.addListener("demo:cross", (text: unknown) => {
      pushInbound("event", String(text));
      pushLog({
        kind: "event",
        title: "收到跨窗口事件 demo:cross",
        payload: text,
        detail: "由另一个窗口经宿主转发过来",
      });
    });
  }
  return libModule;
}

/**
 * 原生宿主：等注入的桥（Tauri 的 `window.__TAURI__` / MyGo 的 `window.mygo`）
 * 与宿主环境（`window.__axonHostEnv`）就绪，再把传输层切到对应实现，然后才 init。
 * 纯浏览器直接跳过。
 */
async function bootstrapHostTransport(lib: any): Promise<void> {
  const w = globalThis as any;
  if (!w.__TAURI__ && !w.mygo && !w.__axonHostEnv) return;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const tauriReady = w.__TAURI__?.core?.invoke && w.__axonHostEnv;
    const mygoReady = typeof w.mygo?.call === "function" && w.__axonHostEnv;
    if (tauriReady || mygoReady) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (w.__TAURI__?.core?.invoke && w.__axonHostEnv) {
    lib.setTransport(new lib.TauriTransport());
  } else if (typeof w.mygo?.call === "function" && w.__axonHostEnv) {
    lib.setTransport(new lib.MyGoTransport());
  }
}

/** 初始化（幂等）。返回是否处于「已连上宿主」模式。 */
export function ensureAxon(): Promise<boolean> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const lib = await getAxonLib();
      await bootstrapHostTransport(lib);
      const status = await lib.AxonInit();
      // 本站消费的是 npm 上已发布的 axon-gui：1.4.1 起才有 mode，
      // 所以部署窗口期里要能容忍旧包（退回 ready 判断）。
      const mode = status.mode ?? (status.ready ? "app" : "web");
      connected.value = mode === "app";
      const transportName = connected.value ? lib.getTransport?.()?.name : undefined;
      hostKind.value =
        transportName === "qwebchannel"
          ? "qt"
          : transportName === "pywebview" ||
              transportName === "tauri" ||
              transportName === "mygo"
            ? transportName
            : "web";
      const strings = stringsFor(currentLang());
      if (mode === "app") {
        const join = currentLang() === "en" ? ", " : "、";
        statusDetail.value = strings.objects((status.objects ?? []).join(join));
      } else if (status.reason === "no-qt-transport") {
        statusDetail.value = strings.plainMode;
      } else {
        statusDetail.value = strings.connectFailed(
          status.reason ?? "unknown",
          String(status.error ?? ""),
        );
      }
      // 给自动化验证脚本一个会合点（普通浏览器里同样存在，只是 connected=false）
      (globalThis as any).__axonDocs = {
        connected: connected.value,
        status: statusDetail.value,
        host: hostKind.value,
      };
      return connected.value;
    } catch (err: any) {
      connected.value = false;
      hostKind.value = "web";
      statusDetail.value = stringsFor(currentLang()).initFailed(String(err?.message || err));
      return false;
    } finally {
      initializing.value = false;
    }
  })();
  return initPromise;
}
