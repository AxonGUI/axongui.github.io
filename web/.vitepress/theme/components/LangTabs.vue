<script setup lang="ts">
import { onMounted } from "vue";
import { activeLang, restoreTabs, selectLang } from "../tabs";

const props = withDefaults(defineProps<{ pythonLabel?: string; rustLabel?: string }>(), {
  pythonLabel: "Python",
  rustLabel: "Rust",
});

onMounted(() => restoreTabs());
</script>

<template>
  <div class="axon-tabs axon-lang-tabs">
    <div class="axon-tabs-bar" role="tablist">
      <button
        type="button"
        role="tab"
        class="axon-tabs-btn"
        :class="{ active: activeLang === 'python' }"
        :aria-selected="activeLang === 'python'"
        @click="selectLang('python')"
      >
        {{ props.pythonLabel }}
      </button>
      <button
        type="button"
        role="tab"
        class="axon-tabs-btn"
        :class="{ active: activeLang === 'rust' }"
        :aria-selected="activeLang === 'rust'"
        @click="selectLang('rust')"
      >
        {{ props.rustLabel }}
      </button>
    </div>
    <div v-show="activeLang === 'python'" class="axon-tabs-panel" role="tabpanel">
      <slot name="python" />
    </div>
    <div v-show="activeLang === 'rust'" class="axon-tabs-panel" role="tabpanel">
      <slot name="rust" />
    </div>
  </div>
</template>
