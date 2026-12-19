// case-settings.ts 单测
// 覆盖：只有持久化成功后才更新内存配置，写入失败不留下与磁盘不一致的状态。
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSettings, loadSettings, removeSettings, saveSettings } from "./case-settings";

const createStore = () => ({
  loadData: vi.fn(async (): Promise<unknown> => ({ debug: false })),
  saveData: vi.fn(async () => ({ code: 0 })),
  removeData: vi.fn(async () => ({ code: 0 })),
});

describe("case-settings 持久化", () => {
  let store: ReturnType<typeof createStore>;

  beforeEach(async () => {
    store = createStore();
    await loadSettings(store);
  });

  const changed = { debug: true, showBreadcrumbButton: false };

  it("新安装和旧配置默认显示面包屑按钮，保留已保存的关闭状态", async () => {
    store.loadData.mockResolvedValueOnce(changed).mockResolvedValueOnce(undefined).mockResolvedValueOnce({ debug: true });
    expect(await loadSettings(store)).toEqual(changed);
    expect(await loadSettings(store)).toEqual({ debug: false, showBreadcrumbButton: true });
    expect(await loadSettings(store)).toEqual({ debug: true, showBreadcrumbButton: true });
  });

  it("saveSettings 成功后才更新缓存", async () => {
    await saveSettings(store, changed);
    expect(store.saveData).toHaveBeenCalledWith("settings.json", changed);
    expect(getSettings()).toEqual(changed);
  });

  it("saveSettings 被拒绝时不更新缓存", async () => {
    store.saveData.mockRejectedValue({ code: 403, msg: "Readonly mode" });
    await expect(saveSettings(store, changed)).rejects.toEqual({ code: 403, msg: "Readonly mode" });
    expect(getSettings()).toEqual({ debug: false, showBreadcrumbButton: true });
  });

  it("removeSettings 被拒绝时保留缓存", async () => {
    await saveSettings(store, changed);
    store.removeData.mockRejectedValue({ code: 403, msg: "Readonly mode" });
    await expect(removeSettings(store)).rejects.toEqual({ code: 403, msg: "Readonly mode" });
    expect(getSettings()).toEqual(changed);
  });

  it("removeSettings 成功后才恢复默认值", async () => {
    await saveSettings(store, changed);
    await removeSettings(store);
    expect(getSettings()).toEqual({ debug: false, showBreadcrumbButton: true });
  });
});
