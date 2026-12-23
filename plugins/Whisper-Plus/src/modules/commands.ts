import type { Plugin } from "siyuan";
import { CONFIG_FEATURE_MENU_ITEMS, SLASH_LAYOUT_OPTIONS, PluginConfig } from "../config";
import { SCHEME_MENU_DEFS } from "./scheme-manager";
import { getThemeState } from "./theme-state";
import { ThemeManager } from "./theme-manager";

type CommandDef = Parameters<Plugin["addCommand"]>[0];
/** 内核命令注册表支持的 `when` 条件不在旧版类型里，这里补上 */
type CommandDefWithWhen = CommandDef & { when?: () => boolean };

/**
 * 命令面板命令：切换主题、切换样式特性、切换到特定配色方案。
 * 注册后可在命令面板中调用，并可在「设置 - 快捷键」中自定义快捷键。
 *
 * 命令只在当前外观使用浅吟主题时可见/可执行：命令注册表按 `when` 过滤，
 * 主题未开启时命令面板里不出现这些命令；回调里再判断一次，避免快捷键等路径绕过过滤。
 */
export class CommandManager {
  constructor(
    private readonly plugin: Plugin,
    private readonly config: PluginConfig,
    private readonly themeManager: ThemeManager,
  ) {}

  init(): void {
    // 使用/禁用浅吟主题
    this.addCommand({
      langKey: "cmd_toggle_theme",
      hotkey: "⌥⇧W",
      callback: () => {
        void this.themeManager.toggleTheme();
      },
    });

    // 样式特性开关
    for (const item of CONFIG_FEATURE_MENU_ITEMS) {
      this.addCommand({
        langKey: `cmd_toggle_${item.key}`,
        callback: () => {
          this.config.set(item.key, !this.config.get(item.key));
        },
      });
    }

    // 切换到特定配色方案
    for (const def of SCHEME_MENU_DEFS) {
      for (const option of def.options) {
        this.addCommand({
          langKey: `cmd_scheme_${def.key}_${option.value}`,
          callback: () => {
            this.config.set(def.key, option.value);
          },
        });
      }
    }

    // 切换斜杠菜单排版模式
    for (const option of SLASH_LAYOUT_OPTIONS) {
      this.addCommand({
        langKey: `cmd_slash_layout_${option.value}`,
        callback: () => {
          this.config.set("multicolumn_slash_layout", option.value);
        },
      });
    }
  }

  /** 注册仅在浅吟主题开启时生效的命令 */
  private addCommand(def: CommandDefWithWhen): void {
    const run = def.callback as ((...args: unknown[]) => void) | undefined;
    this.plugin.addCommand({
      ...def,
      // 命令面板按 `when` 过滤；回调里再拦一道，避免快捷键等路径绕过过滤
      when: () => getThemeState().isWhisper,
      callback: (...args: unknown[]) => {
        if (!getThemeState().isWhisper) {
          return;
        }
        run?.(...args);
      },
    });
  }

  destroy(): void {
    // 命令由思源在插件卸载时统一移除，无需手动清理
  }
}
