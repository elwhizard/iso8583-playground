<template>
  <div>
    <header class="page-header">
      <h2 class="page-title">{{ meta.title }}</h2>
      <p class="page-desc">
        {{ meta.description }}
        <template v-if="sidebar.activeTab === 'customSpec'">
          .
          <Button
            label="Read the guide here"
            text
            link
            @click="showGuide = true"
          />
        </template>
      </p>
    </header>

    <div v-show="sidebar.activeTab === 'create'">
      <CreateTab />
    </div>
    <div v-show="sidebar.activeTab === 'parse'">
      <ParseTab />
    </div>
    <div v-if="sendEnabled" v-show="sidebar.activeTab === 'send'">
      <SendTab />
    </div>
    <div v-if="simulatorEnabled" v-show="sidebar.activeTab === 'simulator'">
      <SimulatorTab />
    </div>
    <div v-if="flowTestEnabled" v-show="sidebar.activeTab === 'flowTest'">
      <FlowTestTab />
    </div>
    <div v-show="sidebar.activeTab === 'customSpec'">
      <CustomSpecTab />
    </div>
    <div v-show="sidebar.activeTab === 'converter'">
      <ConverterTab />
    </div>

    <DefinitionGuideModal :open="showGuide" @close="showGuide = false" />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useSidebarStore } from "@/stores/sidebar";

const sidebar = useSidebarStore();
const runtime = useRuntimeConfig();
const showGuide = ref(false);

const { enableSend: sendEnabled, enableSimulator: simulatorEnabled, enableFlowTest: flowTestEnabled } = runtime.public;

const tabMeta = {
  create: {
    title: "Create ISO 8583 Message",
    description: "Build a new ISO 8583 message from scratch",
  },
  parse: {
    title: "Parse ISO 8583 Message",
    description: "Decode a raw ISO 8583 message into MTI, bitmap, and data elements",
  },
  send: {
    title: "Send ISO 8583 Message",
    description: "Send an ISO 8583 message via TCP and view the response",
  },
  simulator: {
    title: "Transaction Simulator",
    description: "Run high-volume transaction tests against an ISO 8583 endpoint",
  },
  flowTest: {
    title: "Message Flow Test",
    description: "Test a complete ISO 8583 transaction flow: 0100 → 0110 → 0200 → 0210",
  },
  customSpec: {
    title: "Create Custom Specification",
    description: "Build ISO 8583 data element specifications and export as JSON",
  },
  converter: {
    title: "ISO 8583 ↔ ISO 20022 Converter",
    description: "Convert between ISO 8583 messages and ISO 20022 cain domain XML",
  },
} as const;

const meta = computed(() => tabMeta[sidebar.activeTab]);
</script>

<style scoped>
.page-header {
  margin-bottom: 1.125rem;
}

.page-title {
  font-size: 1.125rem;
  font-weight: 600;
  margin: 0;
  color: var(--p-text-color);
  letter-spacing: -0.01em;
}

.page-desc {
  font-size: 0.9375rem;
  color: var(--p-text-muted-color);
  margin: 0.1875rem 0 0;
}
</style>
