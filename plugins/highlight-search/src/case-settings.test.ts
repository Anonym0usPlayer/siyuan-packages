// case-settings.ts 单测
// 覆盖：只有持久化成功后才更新内存配置，写入失败不留下与磁盘不一致的状态。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSettings, loadSettings, removeSettings, saveSettings } from "./case-settings";

const createStore = () => ({
  loadData: vi.fn(async () => ({ debug: false })),
  saveData: vi.fn(async () => ({ code: 0 })),
  removeData: vi.fn(async () => ({ code: 0 })),
});

describe("case-settings 持久化", () => {
  let store: ReturnType<typeof createStore>;

  beforeEach(async () => {
    store = createStore();
    await loadSettings(store);
  });

  it("saveSettings 成功后才更新缓存", async () => {
    await saveSettings(store, { debug: true });
    expect(store.saveData).toHaveBeenCalledWith("settings.json", { debug: true });
    expect(getSettings().debug).toBe(true);
  });

  it("saveSettings 被拒绝时不更新缓存", async () => {
    store.saveData.mockRejectedValue({ code: 403, msg: "Readonly mode" });
    await expect(saveSettings(store, { debug: true })).rejects.toEqual({ code: 403, msg: "Readonly mode" });
    expect(getSettings().debug).toBe(false);
  });

  it("removeSettings 被拒绝时保留缓存", async () => {
    await saveSettings(store, { debug: true });
    store.removeData.mockRejectedValue({ code: 403, msg: "Readonly mode" });
    await expect(removeSettings(store)).rejects.toEqual({ code: 403, msg: "Readonly mode" });
    expect(getSettings().debug).toBe(true);
  });

  it("removeSettings 成功后才恢复默认值", async () => {
    await saveSettings(store, { debug: true });
    await removeSettings(store);
    expect(getSettings().debug).toBe(false);
  });
});
