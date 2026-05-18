<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
import { useThemeStore } from "@/stores/theme";

const theme = useThemeStore();

useHead({
  htmlAttrs: {
    lang: "en",
    class: () => (theme.isDark ? "app-dark" : ""),
  },
});
</script>
