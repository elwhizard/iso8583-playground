<template>
  <Tabs v-model:value="subTab">
    <TabList>
      <Tab value="design">Design</Tab>
      <Tab value="run">Run</Tab>
    </TabList>
    <TabPanels>
      <TabPanel value="design">
        <SimulatorDesignTab @run-simulation="handleRunSimulation" />
      </TabPanel>
      <TabPanel value="run">
        <SimulatorRunTab
          :preloaded-definition="pendingDefinition"
          @switch-to-design="subTab = 'design'"
        />
      </TabPanel>
    </TabPanels>
  </Tabs>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { SimulatorDefinition } from "#shared/utils/simulator-types";

const subTab = ref<"design" | "run">("design");
const pendingDefinition = ref<SimulatorDefinition | null>(null);

function handleRunSimulation(definition: SimulatorDefinition) {
  pendingDefinition.value = definition;
  subTab.value = "run";
}
</script>
