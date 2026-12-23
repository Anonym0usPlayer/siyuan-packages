import type { IEventBusMap, Plugin } from "siyuan";
import { Menu } from "siyuan";
import { CONFIG_MENU_GROUPS, CONFIG_MOBILE_MENU_GROUPS, PluginConfig } from "../config";
import { isMobile } from "../utils";
import { getAppearanceMode, setAppearanceMode } from "../api";
import { buildConfigMenu } from "./menu-builder";
import { getThemeState } from "./theme-state";
import { ThemeManager } from "./theme-manager";

/** 注入到「外观模式」菜单里的节点标记，用于防重复插入与卸载清理 */
const MARK = "data-whisper-item";
/** 已绑定点击监听的菜单元素标记 */
const BOUND = "data-whisper-bound";

type MenuManager = { remove?: () => void };

/** 思源外观模式菜单里三项的 data-id，用于把它们并入插件块 */
const MODE_IDS = ["themeLight", "themeDark", "themeOS"] as const;

/**
 * 配置入口（作为主题配套模块，只在当前外观使用浅吟主题时运行；主题未开启时完全静默）
 *
 * - 桌面端：不占顶栏，直接把插件的配置项平铺进思源原生的「外观模式」菜单（#barMode 弹出的那个），
 *   主题开关、各项特性开关跟在原生菜单项后面，配色方案与斜杠菜单排版仍以下一级子菜单呈现。
 * - 移动端：没有「外观模式」入口，仍用顶栏按钮（底部弹出的 sheet 菜单）。
 */
export class ConfigMenu {
  private topBarButton: HTMLElement | null = null;
  private menu: Menu | null = null;
  private boundMenu: HTMLElement | null = null;

  constructor(
    private readonly plugin: Plugin,
    private readonly config: PluginConfig,
    private readonly themeManager: ThemeManager,
  ) {}

  init(): void {
    if (!isMobile()) {
      // 桌面端：外观模式菜单每次打开时把配置项插进去
      this.plugin.eventBus.on("common-menu-open", this.onCommonMenuOpen);
      return;
    }
    // 移动端：addTopBar 在挂载失败时返回 undefined，归一成 null 以保持字段语义
    this.topBarButton =
      this.plugin.addTopBar({
        icon: "iconWhisperFlower",
        title: this.menuTitle,
        callback: () => this.openMobileMenu(),
      }) ?? null;
  }

  destroy(): void {
    this.plugin.eventBus.off("common-menu-open", this.onCommonMenuOpen);

    this.unbindMenu();
    document.querySelectorAll(`[${MARK}]`).forEach((element) => element.remove());
    this.topBarButton?.remove();
    this.topBarButton = null;

    this.menu?.close();
    this.menu = null;
  }

  private get menuTitle(): string {
    return (this.plugin.i18n.whisper_theme_menu as string | undefined) ?? "whisper_theme_menu";
  }

  private onCommonMenuOpen = (event: CustomEvent<IEventBusMap["common-menu-open"]>): void => {
    const { menu, name } = event.detail ?? {};
    // 模块启停由主题状态驱动，这里再按当下状态兜底：非浅吟主题不注入任何项
    if (name !== "barmode" || !(menu instanceof HTMLElement) || !getThemeState().isWhisper) {
      return;
    }
    this.injectIntoMenu(menu);
  };

  /**
   * 把配置项平铺进外观模式菜单
   *
   * 用插件自己的 `buildConfigMenu` 生成节点再搬进去，保证配置项只有一份定义。
   * 搬过来的项属于另一个 Menu 实例，点击后原生菜单不一定会自己收起，
   * 所以在菜单上一并绑一个捕获阶段的监听，命中注入项时补一次关闭。
   */
  private injectIntoMenu(menu: HTMLElement): void {
    const container = menu.querySelector(".b3-menu__items");
    if (!container || container.querySelector(`[${MARK}]`)) {
      return;
    }

    const built = new Menu("whisper-appearance-items");
    this.addAppearanceModeItems(built);
    built.addSeparator();
    buildConfigMenu(built, {
      plugin: this.plugin,
      config: this.config,
      themeManager: this.themeManager,
      includeToolbarFusion: true,
      includeSlashLayout: true,
      groups: CONFIG_MENU_GROUPS,
    });

    const builtItems = built.element.querySelector(".b3-menu__items");
    if (!builtItems) {
      return;
    }

    const children = Array.from(builtItems.children);
    // 前三项是自建的「浅色 / 深色 / 跟随系统」，其余是分隔线与配置项
    const fallbackModes = children.slice(0, MODE_IDS.length);
    const rest = children.slice(MODE_IDS.length);

    // 原生菜单里本来就有这三项：优先复用它们（click 由内核绑定，行为与原生完全一致），
    // 只是把它们从原位挪到插件块的开头；只有找不到时才用自建的兜底项
    const nativeModes = MODE_IDS.map((id) => container.querySelector<HTMLElement>(`:scope > .b3-menu__item[data-id="${id}"]`)).filter(
      (element): element is HTMLElement => element !== null,
    );
    const modes = nativeModes.length === MODE_IDS.length ? nativeModes : fallbackModes;

    const nodes = [...modes, ...rest];
    nodes.forEach((node) => node.setAttribute(MARK, ""));
    container.append(...nodes);

    this.bindMenu(menu);
  }

  /** 自建的外观模式三项，仅在内核菜单项缺失时使用 */
  private addAppearanceModeItems(menu: Menu): void {
    const current = getAppearanceMode();
    const languages = (window as unknown as { siyuan?: { languages?: Record<string, string> } }).siyuan?.languages ?? {};
    const defs = [
      { mode: 0 as const, id: MODE_IDS[0], icon: "iconLight", key: "themeLight", fallback: "浅色" },
      { mode: 1 as const, id: MODE_IDS[1], icon: "iconDark", key: "themeDark", fallback: "深色" },
      { mode: 2 as const, id: MODE_IDS[2], icon: "iconMode", key: "themeOS", fallback: "跟随系统" },
    ];

    for (const def of defs) {
      menu.addItem({
        id: def.id,
        icon: def.icon,
        label: languages[def.key] ?? def.fallback,
        current: current === def.mode,
        click: () => {
          void setAppearanceMode(def.mode);
        },
      });
    }
  }

  private bindMenu(menu: HTMLElement): void {
    if (this.boundMenu === menu) {
      return;
    }
    this.unbindMenu();
    menu.addEventListener("click", this.onInjectedItemClick, true);
    menu.setAttribute(BOUND, "");
    this.boundMenu = menu;
  }

  private unbindMenu(): void {
    if (!this.boundMenu) {
      return;
    }
    this.boundMenu.removeEventListener("click", this.onInjectedItemClick, true);
    this.boundMenu.removeAttribute(BOUND);
    this.boundMenu = null;
  }

  private onInjectedItemClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(`[${MARK}]`)) {
      return;
    }
    // 带子菜单的父项是「展开子菜单」，不关闭
    const item = target.closest(".b3-menu__item");
    if (item?.querySelector(":scope > .b3-menu__submenu")) {
      return;
    }
    // 等配置写入与界面重绘跑完再收起菜单
    setTimeout(() => this.closeCurrentMenu(), 0);
  };

  private closeCurrentMenu(): void {
    const manager = (window as unknown as { siyuan?: { menus?: { menu?: MenuManager } } }).siyuan?.menus?.menu;
    manager?.remove?.();
  }

  /** 移动端：顶栏按钮弹出的底部 sheet 菜单 */
  private openMobileMenu(): void {
    Menu.toggle({
      target: this.topBarButton ?? undefined,
      id: "whisper-config-menu",
      closeCB: () => {
        this.menu = null;
      },
      build: (menu) => {
        buildConfigMenu(menu, {
          plugin: this.plugin,
          config: this.config,
          themeManager: this.themeManager,
          includeToolbarFusion: false,
          includeSlashLayout: false,
          groups: CONFIG_MOBILE_MENU_GROUPS,
        });
        // 记下实例：插件卸载时要收起还开着的菜单
        this.menu = menu;
      },
      show: (menu) => {
        menu.fullscreen("bottom");
      },
    });
  }
}
