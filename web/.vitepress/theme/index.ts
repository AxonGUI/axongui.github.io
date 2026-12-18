import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import Layout from "./Layout.vue";
import LiveDemo from "./components/LiveDemo.vue";
import CrossInbox from "./components/CrossInbox.vue";
import HostTabs from "./components/HostTabs.vue";
import LangTabs from "./components/LangTabs.vue";
import AppOnly from "./components/AppOnly.vue";
import "@shikijs/twoslash/style-rich.css";
import "./custom.css";

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    // 直接在 markdown 里用 <LiveDemo id="call" />
    app.component("LiveDemo", LiveDemo);
    app.component("CrossInbox", CrossInbox);
    app.component("HostTabs", HostTabs);
    app.component("LangTabs", LangTabs);
    app.component("AppOnly", AppOnly);
  },
} satisfies Theme;
