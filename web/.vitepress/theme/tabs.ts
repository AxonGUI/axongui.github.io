import { ref } from "vue";

/** 文档站的两组页签：宿主（快速开始用）与宿主语言（示例 / API 用）。 */
export type HostId = "pyside6" | "pywebview" | "tauri" | "mygo";
export type LangId = "python" | "rust" | "go";

export const HOSTS: { id: HostId; label: string }[] = [
  { id: "pyside6", label: "PySide6" },
  { id: "pywebview", label: "pywebview" },
  { id: "tauri", label: "Tauri 2" },
  { id: "mygo", label: "MyGo (Go)" },
];

export const activeHost = ref<HostId>("pyside6");
export const activeLang = ref<LangId>("python");

const HOST_KEY = "axon-docs-host";
const LANG_KEY = "axon-docs-lang";
const HOST_IDS: HostId[] = ["pyside6", "pywebview", "tauri", "mygo"];
const LANG_IDS: LangId[] = ["python", "rust", "go"];

/** 客户端挂载时从 localStorage 恢复选择；服务端渲染期间不碰 window。 */
export function restoreTabs(): void {
  if (typeof window === "undefined") return;
  try {
    const host = window.localStorage.getItem(HOST_KEY);
    if (host && (HOST_IDS as string[]).includes(host)) activeHost.value = host as HostId;
    const lang = window.localStorage.getItem(LANG_KEY);
    if (lang && (LANG_IDS as string[]).includes(lang)) activeLang.value = lang as LangId;
  } catch {
    // 隐私模式 / 禁用存储：用默认值即可
  }
}

export function selectHost(id: HostId): void {
  activeHost.value = id;
  try {
    window.localStorage.setItem(HOST_KEY, id);
  } catch {}
}

export function selectLang(id: LangId): void {
  activeLang.value = id;
  try {
    window.localStorage.setItem(LANG_KEY, id);
  } catch {}
}
