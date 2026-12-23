import type { PluginConfig } from "../config";

/**
 * 多列斜杠菜单：样式与四方向键导航都由插件提供，主题侧不需要任何改动。
 *
 * 为什么样式也放插件：主题的 theme.css 需要重新构建才会生效，改排版后主题没重编就会出现
 * 「切换了但样式没变」；交给插件在运行时注入，开关与排版切换都是即时生效的。
 *
 * 两种排版（面板统一拉宽到 800px、4 列，由配置 multicolumn_slash_layout 切换）：
 * - span（分组对齐）：CSS Grid 行优先，分隔条贯通整行，行与行严格对齐，组尾不满一行时留空位
 * - cell（紧凑填充）：多列文档流（column-count），纵向填充——先填满第一列再填第二列，
 *   分隔条随列内流排列，不留空位；grid 的自动流只有行优先，做不到列优先，故这里改用多列
 * - 仅桌面端 1000px 以上生效；项数少于约 13 个时保持原生单列窄菜单
 */

type Direction = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

interface CenterPoint {
  el: HTMLElement;
  x: number;
  y: number;
}

const STYLE_ID = "whisper-slash-menu-style";
/** 功能总开关：挂在 html 上，样式与按键处理都以它为准 */
const ROOT_CLASS = "whisper-slash-menu";
/** 按列排列排版（列优先） */
const COLUMN_CLASS = "whisper-slash-menu--column";
const ENABLE_KEY = "multicolumn_slash" as const;
const LAYOUT_KEY = "multicolumn_slash_layout" as const;
const DIRECTION_KEYS: readonly string[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
const FOCUS_CLASS = "b3-list-item--focus";

const CSS = `
@media screen and (min-width: 1000px) {
  .${ROOT_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) {
    max-height: min(80vh, 550px);
    /* 原生 max-width: 50vw 会把拉宽后的菜单截断 */
    max-width: unset;
    padding: 8px;
  }

  .${ROOT_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-auto-rows: min-content;
    column-gap: 8px;
    min-width: 800px;
    align-content: start;
  }

  /* 填满整栏；横向不再留原生 8px 外边距，列间距交给 column-gap 控制 */
  .${ROOT_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div > .b3-list-item {
    width: 100% !important;
    margin: 1px 0;
  }

  /* 分组对齐：分隔条贯通整行 */
  .${ROOT_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div > .b3-menu__separator {
    grid-column: 1 / -1;
    margin: 4px 0;
    width: auto;
  }

  /*
   * 按列排列：多列文档流，纵向填充 —— 先填满第一列，再填第二列，直到最后一列。
   * grid 的自动流只有行优先，做不到列优先，所以这里用 column-count。
   *
   * 行对齐的关键：不让任何元素打破「一项一格」的纵向节奏。
   * 一项 = line-height(28px) + 上下各 1px 外边距 = 30px；
   * 分隔条做成同样高度（28 + 2）并在槽位中间画一条线，于是每列的元素都落在同一条 30px 网格上，
   * 跨列的行自然对齐，分隔线也落在行边界上。
   */
  .${ROOT_CLASS}.${COLUMN_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div {
    display: block;
    column-count: 4;
    column-gap: 8px;
    column-fill: balance;
  }

  /*
   * 命令不换行，保证每项都是单行、等高；也不允许被拆到两列。
   * 高度用 border-box 钉死为「行高 + 2px」，间距改用 padding：
   * 块级流里相邻项的上下外边距会合并（1px + 1px 只算 1px），步长会变成 29px，
   * 各列首项也会因为首尾外边距处理不一致而差 1px —— 这样网格就对不齐了。
   */
  .${ROOT_CLASS}.${COLUMN_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div > .b3-list-item {
    box-sizing: border-box;
    width: 100% !important;
    height: calc(var(--b3-ui-list-height, 28px) + 2px);
    padding: 1px 4px;
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    break-inside: avoid;
  }

  /* 分隔条占满一个项高，线段在槽位内垂直居中 */
  .${ROOT_CLASS}.${COLUMN_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div > .b3-menu__separator {
    position: relative;
    box-sizing: border-box;
    width: 100%; /* button 的 width:auto 是收缩适应，空内容会变成 0 */
    height: calc(var(--b3-ui-list-height, 28px) + 2px);
    margin: 0;
    background: none;
    break-inside: avoid;
  }

  .${ROOT_CLASS}.${COLUMN_CLASS} .protyle-hint.hint--menu:has(> div > :nth-child(14)) > div > .b3-menu__separator::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    border-top: 1px solid var(--b3-border-color, rgba(0, 0, 0, 0.12));
  }
}
`;

export class SlashMenu {
  private readonly applyState: () => void;
  private readonly keydown: (evt: KeyboardEvent) => void;

  constructor(private readonly config: PluginConfig) {
    this.applyState = () => this.syncState();
    this.keydown = (evt) => this.handleKeydown(evt);
  }

  init(): void {
    this.injectStyle();
    this.syncState();
    // 开关与排版都即时生效：改完配置只切 html 上的类，样式随之切换，无需重载
    this.config.onConfigChanged(ENABLE_KEY, this.applyState);
    this.config.onConfigChanged(LAYOUT_KEY, this.applyState);
    window.addEventListener("keydown", this.keydown, true);
  }

  destroy(): void {
    this.config.offConfigChanged(ENABLE_KEY, this.applyState);
    this.config.offConfigChanged(LAYOUT_KEY, this.applyState);
    window.removeEventListener("keydown", this.keydown, true);

    const root = document.documentElement;
    root.classList.remove(ROOT_CLASS, COLUMN_CLASS);
    document.getElementById(STYLE_ID)?.remove();
  }

  private injectStyle(): void {
    if (document.getElementById(STYLE_ID)) {
      return;
    }
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  /** 早期版本用过 span / cell 命名，这里统一收敛到 row / column，避免旧配置失效 */
  private resolveLayout(): "row" | "column" {
    const value = this.config.get(LAYOUT_KEY);
    return value === "column" || value === "cell" ? "column" : "row";
  }

  private syncState(): void {
    const root = document.documentElement;
    const enabled = this.config.get(ENABLE_KEY) === true;
    root.classList.toggle(ROOT_CLASS, enabled);
    root.classList.toggle(COLUMN_CLASS, enabled && this.resolveLayout() === "column");
  }

  /**
   * 编辑器内的斜杠菜单。
   * 表格、思维导图等轻量编辑器（.protyle-lite-fragment）会把菜单挂到 body 上，需要额外兜底查找。
   */
  private findHintMenu(editor: HTMLElement): HTMLElement | null {
    const menu = editor.querySelector<HTMLElement>(":scope > .protyle-hint.hint--menu:not(.fn__none)");
    if (menu || !editor.classList.contains("protyle-lite-fragment")) {
      return menu;
    }

    const root = editor.classList.contains("mindmap-view__editor") ? (editor.closest(".mindmap-view") ?? document.body) : document.body;
    const menus = root.querySelectorAll<HTMLElement>(":scope > .protyle-hint.protyle-hint--lite-overlay.hint--menu:not(.fn__none)");
    return menus.length === 1 ? menus[0] : null;
  }

  private getItems(menu: HTMLElement): HTMLElement[] {
    return Array.from(menu.querySelectorAll<HTMLElement>(".b3-list-item"));
  }

  /** 所有项左边缘一致说明还是单栏，此时不该接管按键 */
  private isGrid(items: HTMLElement[]): boolean {
    const lefts = items.map((el) => Math.round(el.getBoundingClientRect().left));
    return Math.max(...lefts) - Math.min(...lefts) > 1;
  }

  private computeCenters(items: HTMLElement[]): CenterPoint[] {
    return items.map((el) => {
      const rect = el.getBoundingClientRect();
      return { el, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
  }

  /**
   * 朝指定方向取中心点最近的一项。
   * 不按行列索引：命令名换行会让行高不一致，几何就近才不会跳错。
   */
  private selectClosest(centers: CenterPoint[], from: CenterPoint, direction: Direction): HTMLElement | null {
    // 上下方向只认同一列附近（横向偏差不超过半个项宽），避免斜着跳到相邻栏
    const xTolerance = Math.max(from.el.getBoundingClientRect().width / 2, 10);

    let accept: (c: CenterPoint) => boolean;
    switch (direction) {
      case "ArrowUp":
        accept = (c) => c.y < from.y - 1 && Math.abs(c.x - from.x) <= xTolerance;
        break;
      case "ArrowDown":
        accept = (c) => c.y > from.y + 1 && Math.abs(c.x - from.x) <= xTolerance;
        break;
      case "ArrowLeft":
        accept = (c) => c.x < from.x - 1;
        break;
      default:
        accept = (c) => c.x > from.x + 1;
    }

    let best: HTMLElement | null = null;
    let bestDistance = Infinity;
    for (const c of centers) {
      if (c.el === from.el || !accept(c)) {
        continue;
      }
      const dx = c.x - from.x;
      const dy = c.y - from.y;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        best = c.el;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** 同一列里最上 / 最下的一项，供 ↑/↓ 到边界时环绕（行优先网格里上下属于同一列） */
  private findEdgeInColumn(centers: CenterPoint[], from: CenterPoint, edge: "top" | "bottom"): HTMLElement | null {
    const tolerance = Math.max(from.el.getBoundingClientRect().width / 2, 10);

    let best: CenterPoint | null = null;
    for (const c of centers) {
      if (c.el === from.el || Math.abs(c.x - from.x) > tolerance) {
        continue;
      }
      if (!best || (edge === "top" ? c.y < best.y : c.y > best.y)) {
        best = c;
      }
    }
    return best ? best.el : null;
  }

  /** 同一行里最左 / 最右的一项，供 ←/→ 到边界时环绕 */
  private findEdgeInRow(centers: CenterPoint[], from: CenterPoint, edge: "leftmost" | "rightmost"): HTMLElement | null {
    const fromRect = from.el.getBoundingClientRect();
    const fromY = fromRect.top + fromRect.height / 2;

    let best: CenterPoint | null = null;
    for (const c of centers) {
      if (c.el === from.el) {
        continue;
      }
      const rect = c.el.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      if (Math.abs(y - fromY) > Math.min(fromRect.height, rect.height) / 2) {
        continue;
      }
      if (!best || (edge === "leftmost" ? c.x < best.x : c.x > best.x)) {
        best = c;
      }
    }
    return best ? best.el : null;
  }

  /** 沿 DOM 顺序推进；到头环绕。只在几何查找全部失败时兜底 */
  private stepByDom(items: HTMLElement[], current: HTMLElement, delta: 1 | -1): HTMLElement | null {
    const index = items.indexOf(current);
    if (index === -1) {
      return items[0] ?? null;
    }
    const next = index + delta;
    if (next >= 0 && next < items.length) {
      return items[next];
    }
    return delta > 0 ? (items[0] ?? null) : (items[items.length - 1] ?? null);
  }

  private moveFocus(menu: HTMLElement, target: HTMLElement | null): boolean {
    if (!target) {
      return false;
    }
    const current = menu.querySelector<HTMLElement>(`.${FOCUS_CLASS}`);
    if (current === target) {
      return false;
    }
    current?.classList.remove(FOCUS_CLASS);
    target.classList.add(FOCUS_CLASS);
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }

  private handleKeydown(evt: KeyboardEvent): void {
    if (!document.documentElement.classList.contains(ROOT_CLASS) || !DIRECTION_KEYS.includes(evt.key)) {
      return;
    }
    if (evt.defaultPrevented || evt.isComposing || evt.altKey || evt.shiftKey || evt.ctrlKey || evt.metaKey) {
      return;
    }
    if (!(evt.target instanceof Element) || evt.target.closest("input, textarea, select")) {
      return;
    }

    // 只在当前正在编辑的编辑器里接管，避免抢走搜索框、对话框等其他输入位置的按键
    const editor = evt.target.closest<HTMLElement>(".protyle");
    if (!editor?.isConnected || document.activeElement?.closest(".protyle") !== editor) {
      return;
    }

    const menu = this.findHintMenu(editor);
    if (!menu || menu.getClientRects().length === 0) {
      return;
    }

    const items = this.getItems(menu);
    if (items.length === 0 || !this.isGrid(items)) {
      return;
    }

    evt.preventDefault();
    evt.stopPropagation();

    let current = menu.querySelector<HTMLElement>(`.${FOCUS_CLASS}`);
    if (!current) {
      current = items[0];
      current.classList.add(FOCUS_CLASS);
    }

    const centers = this.computeCenters(items);
    const from = centers.find((c) => c.el === current) ?? this.computeCenters([current])[0];
    const direction = evt.key as Direction;

    if (this.moveFocus(menu, this.selectClosest(centers, from, direction))) {
      return;
    }

    // 两种排版的 DOM 顺序与视觉顺序不同，边界兜底也要分开处理：
    // - 分组对齐（grid，行优先）：上下属于同一列，到边界在同列内环绕
    // - 紧凑填充（多列，列优先）：DOM 顺序即视觉顺序，到边界接着走下一列
    const columnMajor = document.documentElement.classList.contains(COLUMN_CLASS);
    if (direction === "ArrowDown") {
      this.moveFocus(
        menu,
        columnMajor ? this.stepByDom(items, current, 1) : (this.findEdgeInColumn(centers, from, "top") ?? this.stepByDom(items, current, 1)),
      );
    } else if (direction === "ArrowUp") {
      this.moveFocus(
        menu,
        columnMajor ? this.stepByDom(items, current, -1) : (this.findEdgeInColumn(centers, from, "bottom") ?? this.stepByDom(items, current, -1)),
      );
    } else if (direction === "ArrowRight") {
      this.moveFocus(menu, this.findEdgeInRow(centers, from, "leftmost"));
    } else {
      this.moveFocus(menu, this.findEdgeInRow(centers, from, "rightmost"));
    }
  }
}
