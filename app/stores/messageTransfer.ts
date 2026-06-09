import { defineStore } from "pinia";
import { useSidebarStore } from "./sidebar";

export const useMessageTransferStore = defineStore("messageTransfer", {
  state: () => ({
    pendingMessage: null as string | null,
  }),
  actions: {
    transferMessage(msg: string) {
      this.pendingMessage = msg;
      useSidebarStore().setActiveTab("send");
    },
    consumePendingMessage(): string | null {
      const msg = this.pendingMessage;
      this.pendingMessage = null;
      return msg;
    },
    async transferToConverter(mti: string, elements: Record<number, string>) {
      const { useConverterStore } = await import("./converter");
      const converter = useConverterStore();
      converter.loadFromParsedMessage(mti, elements);
      useSidebarStore().setActiveTab("converter");
    },
  },
});
