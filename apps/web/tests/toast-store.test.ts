import { beforeEach, describe, expect, test } from "bun:test";

import { useToastStore } from "../src/lib/store/toast-store";

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
});

describe("toast store", () => {
  test("pushes default and custom variant toasts", () => {
    const store = useToastStore.getState();
    store.push({ title: "Queued" });
    store.push({
      title: "Synced",
      description: "Repositories refreshed",
      variant: "success",
    });

    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(2);
    expect(toasts[0]!.variant).toBe("default");
    expect(toasts[1]!.variant).toBe("success");
    expect(toasts[1]!.description).toBe("Repositories refreshed");
    expect(toasts[0]!.id).not.toBe(toasts[1]!.id);
  });

  test("keeps at most four recent toasts", () => {
    const store = useToastStore.getState();
    for (let index = 0; index < 6; index += 1) {
      store.push({ title: `Toast ${index}` });
    }

    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(4);
    expect(toasts[0]!.title).toBe("Toast 2");
    expect(toasts[3]!.title).toBe("Toast 5");
  });

  test("dismisses toasts by id", () => {
    const store = useToastStore.getState();
    const firstId = store.push({ title: "First" });
    const secondId = store.push({ title: "Second" });

    store.dismiss(firstId);

    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]!.id).toBe(secondId);
  });
});
