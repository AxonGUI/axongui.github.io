<script setup lang="ts">
import { connected } from "../axon";

/**
 * 只在桌面客户端形态（连上宿主后端）显示的内容。
 * 纯网页访问时整块不渲染 —— 用例：只对客户端有意义的「点一下试试」区块。
 */
</script>

<template>
  <template v-if="connected"><slot /></template>
</template>
