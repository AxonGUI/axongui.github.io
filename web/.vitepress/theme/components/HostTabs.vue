<script setup lang="ts">
import { onMounted } from "vue";
import { HOSTS, activeHost, restoreTabs, selectHost } from "../tabs";

onMounted(() => restoreTabs());
</script>

<template>
  <div class="axon-tabs axon-host-tabs">
    <div class="axon-tabs-bar" role="tablist">
      <button
        v-for="h in HOSTS"
        :key="h.id"
        type="button"
        role="tab"
        class="axon-tabs-btn"
        :class="{ active: activeHost === h.id }"
        :aria-selected="activeHost === h.id"
        @click="selectHost(h.id)"
      >
        {{ h.label }}
      </button>
    </div>
    <div
      v-for="h in HOSTS"
      :key="h.id"
      v-show="activeHost === h.id"
      class="axon-tabs-panel"
      role="tabpanel"
    >
      <slot :name="h.id" />
    </div>
  </div>
</template>
