import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useMessageTransferStore } from "../messageTransfer";
import { useSidebarStore } from "../sidebar";

describe("useMessageTransferStore", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("has default state", () => {
    const store = useMessageTransferStore();
    expect(store.pendingMessage).toBeNull();
  });

  it("transferMessage sets pendingMessage and switches to send tab", () => {
    const store = useMessageTransferStore();
    const sidebar = useSidebarStore();
    store.transferMessage("0200test");
    expect(store.pendingMessage).toBe("0200test");
    expect(sidebar.activeTab).toBe("send");
  });

  it("consumePendingMessage returns and clears message", () => {
    const store = useMessageTransferStore();
    store.transferMessage("test-msg");
    const msg = store.consumePendingMessage();
    expect(msg).toBe("test-msg");
    expect(store.pendingMessage).toBeNull();
  });

  it("consumePendingMessage returns null when no pending", () => {
    const store = useMessageTransferStore();
    expect(store.consumePendingMessage()).toBeNull();
  });
});
