<template>
  <Button
    text
    rounded
    :aria-label="theme.isDark ? 'Switch to light mode' : 'Switch to dark mode'"
    @click="theme.toggle"
  >
    <i :class="theme.isDark ? 'pi pi-sun' : 'pi pi-moon'" style="font-size: 1.125rem" />
  </Button>
</template>

<script setup lang="ts">
import { useThemeStore } from "@/stores/theme";

const theme = useThemeStore();
</script>
