import { Constants, getAllEditor, getActiveEditor, Plugin, Setting, showMessage } from "siyuan";
import type { IProtyle, Protyle } from "siyuan";
import { getSettings, loadSettings, removeSettings, saveSettings, type PluginSettings } from "./case-settings";
import { ICON_SEARCH, PLUGIN_ICON_SYMBOLS } from "./icons";
import { getSearchBox, SearchBox } from "./search-box";
import { SearchHostImpl } from "./search-host";
import { isBacklinkPopoverScope, isOpenPopover, isSearchableProtyle } from "./block-dom";
import { CLASS_NAME, isHighlightApiSupported, isMobile } from "./utils";
import "./index.scss";

const BREADCRUMB_BUTTON_ID = "search";

/**
 * 搜索目标：`protyle` 提供文档信息，`scopeEl` 是实际搜索与挂载范围。
 * 反链浮窗里每条反链各自一个 Protyle，但按整个浮窗一起搜索。
 */
interface SearchTarget {
  protyle: IProtyle;
  scopeEl: Element;
}

/** 可搜索的编辑器：排除片段编辑器、嵌套编辑器与后台页签里不可见的编辑器 */
function isSearchableEditor(editor: Protyle | undefined): editor is Protyle {
  const element = editor?.protyle?.element;
  return !!element && isSearchableProtyle(element);
}

function getSearchableEditors(): Protyle[] {
  return getAllEditor().filter(isSearchableEditor);
}

/** 反链浮窗内的编辑器提升为整个浮窗范围 */
function toSearchTarget(protyle: IProtyle): SearchTarget {
  const element = protyle.element;
  return {
    protyle,
    scopeEl: element.closest(".block__popover--backlinks") ?? element,
  };
}

/**
 * 在浮窗内选取搜索目标：反链浮窗返回整个浮窗，悬浮预览返回当前正文。
 * 多个反链条目时用首个条目提供文档信息。
 */
function pickPopoverTarget(popover: Element, editors: Protyle[]): SearchTarget | undefined {
  const editor = editors.find((item) => popover.contains(item.protyle.element));
  if (!editor) return undefined;
  return isBacklinkPopoverScope(popover) ? { protyle: editor.protyle, scopeEl: popover } : toSearchTarget(editor.protyle);
}

/**
 * 顶层打开中的块浮窗。钉住的浮窗会与文档并行使用，不抢占当前文档。
 * 点击反链图标等方式打开浮窗后焦点可能仍在文档里，此时也要能在浮窗里搜索。
 */
function getOpenPopoverTarget(editors: Protyle[]): SearchTarget | undefined {
  const popovers = document.querySelectorAll<HTMLElement>(".block__popover");
  for (let index = popovers.length - 1; index >= 0; index--) {
    const popover = popovers[index];
    if (!isOpenPopover(popover)) {
      continue;
    }
    const target = pickPopoverTarget(popover, editors);
    if (target) return target;
  }
  return undefined;
}

export default class PluginHighlight extends Plugin {
  private host!: SearchHostImpl;

  override async onload() {
    this.host = new SearchHostImpl();
    this.host.bind(this.app, this.i18n as Record<string, string>);

    this.addIcons(PLUGIN_ICON_SYMBOLS);

    this.addCommand({
      langKey: "search",
      hotkey: "⌥⇧⌘F",
      callback: () => {
        this.addSearchElement(false);
      },
    });
    // https://github.com/TCOTC/highlight-search/issues/12
    this.addCommand({
      langKey: "findPrevious",
      hotkey: "",
      callback: () => {
        this.getActiveSearchBox()?.goPrevious();
      },
    });
    this.addCommand({
      langKey: "findNext",
      hotkey: "",
      callback: () => {
        this.getActiveSearchBox()?.goNext();
      },
    });
    this.addCommand({
      langKey: "toggleReplace",
      hotkey: "⌥⇧⌘R",
      callback: () => {
        const target = this.getSearchTarget();
        const selectedText = target ? this.getEditorSelectedText(target.scopeEl) : "";
        const existing = this.getActiveSearchBox();
        if (!existing) {
          // 尚未弹出：打开并展开替换行；有选区则填入搜索框并聚焦替换框
          this.addSearchElement(false);
          this.getActiveSearchBox()?.toggleReplaceRow(true, {
            focus: selectedText ? "replace" : "find",
          });
          return;
        }
        if (selectedText) {
          existing.setSearchText(selectedText);
          existing.toggleReplaceRow(true, { focus: "replace" });
          return;
        }
        existing.cycleFindReplaceFocus();
      },
    });
    this.addCommand({
      langKey: "replaceCurrent",
      hotkey: "",
      callback: () => {
        void this.getActiveSearchBox()?.replaceCurrent();
      },
    });

    this.addTopBar({
      icon: ICON_SEARCH,
      title: (this.i18n as Record<string, string>).topBarTitle,
      position: "right",
      callback: () => {
        if (isMobile()) {
          this.closePanel();
        }
        this.addSearchElement(true);
      },
    });

    await loadSettings(this);
    this.syncBreadcrumbButton();
    await this.host.loadHistory();
    this.setupSetting();

    console.log(this.displayName, "plugin loaded");
  }

  override onunload() {
    this.removeBreadcrumbButton(BREADCRUMB_BUTTON_ID);
    this.host?.dispose();

    console.log(this.displayName, "plugin unloaded");
  }

  override async uninstall() {
    try {
      await removeSettings(this);
    } catch (error) {
      console.error(`${this.displayName}: failed to remove stored data`, error);
    }
    this.host?.removePersistedStorage();

    console.log(this.displayName, "plugin uninstalled");
  }

  private syncBreadcrumbButton() {
    if (!getSettings().showBreadcrumbButton) {
      this.removeBreadcrumbButton(BREADCRUMB_BUTTON_ID);
      return;
    }
    this.addBreadcrumbButton({
      id: BREADCRUMB_BUTTON_ID,
      icon: ICON_SEARCH,
      title: this.i18n.topBarTitle,
      callback: (_event, protyle) => this.addSearchElement(true, toSearchTarget(protyle)),
    });
  }

  private setupSetting() {
    const i18n = this.i18n as Record<string, string>;
    let draft: PluginSettings = { ...getSettings() };

    this.setting = new Setting({
      confirmCallback: async () => {
        await saveSettings(this, draft);
        this.syncBreadcrumbButton();
      },
      destroyCallback: () => {
        draft = { ...getSettings() };
      },
    });

    const addSwitch = (key: keyof PluginSettings, title: string, description: string) => {
      this.setting.addItem({
        title,
        description,
        createActionElement: () => {
          const input = document.createElement("input");
          input.className = "b3-switch fn__flex-center";
          input.type = "checkbox";
          input.checked = draft[key];
          input.addEventListener("change", () => {
            draft = { ...draft, [key]: input.checked };
          });
          return input;
        },
      });
    };
    addSwitch("showBreadcrumbButton", i18n.settingBreadcrumb, i18n.settingBreadcrumbDesc);
    addSwitch("debug", i18n.settingDebug, i18n.settingDebugDesc);
  }

  /** 移动端关闭侧栏/菜单面板（对齐思源 closePanel） */
  closePanel() {
    const menuElement = document.getElementById("menu");
    if (menuElement) {
      menuElement.style.removeProperty("transform");
      menuElement.style.removeProperty("z-index");
    }
    document.getElementById("sidebar")?.style.removeProperty("transform");
    document.getElementById("sidebarRight")?.style.removeProperty("transform");
    document.getElementById("model")?.style.removeProperty("transform");
    const maskElement = document.querySelector(".side-mask") as HTMLElement | null;
    setTimeout(() => {
      maskElement?.classList.add("fn__none");
    }, Constants.TIMEOUT_TRANSITION);
    if (maskElement) {
      maskElement.style.opacity = "";
    }
    (window as any).siyuan.menus.menu.remove();
  }

  private getActiveSearchBox(): SearchBox | undefined {
    // 焦点在搜索框内时直接用它，避免浮窗开启时找不到搜索框
    const focusedElement = document.activeElement?.closest?.(`.${CLASS_NAME}`);
    if (focusedElement) {
      const focusedBox = getSearchBox(focusedElement);
      if (focusedBox) return focusedBox;
    }

    const target = this.getSearchTarget();
    if (!target) return;

    const existingElement = this.getSearchBoxElement(target);
    if (!existingElement) return;

    return getSearchBox(existingElement);
  }

  /**
   * 当前搜索目标：打开的块浮窗优先，否则为活动页签文档。
   * 焦点在侧栏反链等非搜索编辑器时回退到活动窗口。
   */
  private getSearchTarget(): SearchTarget | undefined {
    const active = getActiveEditor();
    if (isMobile()) {
      return active ? { protyle: active.protyle, scopeEl: active.protyle.element } : undefined;
    }

    const editors = getSearchableEditors();
    // 浮窗打开时优先在浮窗内搜索；正在输入搜索框时不被浮窗抢走
    const typing = document.activeElement?.matches?.("input, textarea") === true;
    if (!typing) {
      const popoverTarget = getOpenPopoverTarget(editors);
      if (popoverTarget) return popoverTarget;
    }

    if (isSearchableEditor(active)) {
      return toSearchTarget(active.protyle);
    }

    // 键盘焦点所在编辑器次之：选区偶尔会滞后于焦点
    const focusTarget = document.activeElement;
    if (focusTarget) {
      const focused = editors.find((item) => item.protyle.element.contains(focusTarget));
      if (focused) return toSearchTarget(focused.protyle);
    }

    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (range) {
      const editor = editors.find((item) => item.protyle.element.contains(range.startContainer));
      if (editor) return toSearchTarget(editor.protyle);
    }

    // 侧栏反链等占用选区时，按活动窗口当前页签回退，避免落到同窗口其它文档
    const focusedID = document.querySelector(".layout__wnd--active .layout-tab-bar .item--focus")?.getAttribute("data-id");
    if (focusedID) {
      const editor = editors.find((item) => item.protyle.element.closest(".fn__flex-1[data-id]")?.getAttribute("data-id") === focusedID);
      if (editor) return toSearchTarget(editor.protyle);
    }

    const activeWnd = document.querySelector(".layout__wnd--active");
    const fallback = editors.find((item) => activeWnd?.contains(item.protyle.element)) || editors.find((item) => item.protyle.element.getBoundingClientRect().height > 0) || editors[0];
    return fallback ? toSearchTarget(fallback.protyle) : undefined;
  }

  private getSearchBoxElement(target: SearchTarget): Element | null {
    return isMobile() ? document.querySelector(`.${CLASS_NAME}`) : target.scopeEl.querySelector(`.${CLASS_NAME}`);
  }

  private getEditorSelectedText(scopeEl: Element): string {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return "";
    }
    const range = selection.getRangeAt(0);
    if (!scopeEl.contains(range.commonAncestorContainer)) {
      return "";
    }
    const text = selection.toString();
    return text.trim() || text;
  }

  addSearchElement(fromButton: boolean, target = this.getSearchTarget()) {
    // https://github.com/TCOTC/highlight-search/issues/7
    if (!isHighlightApiSupported()) {
      showMessage(this.displayName + ": " + this.i18n.highlightApiUnsupported, 6000, "error");
    }

    if (!target) {
      console.warn("no protyle found");
      showMessage(`[${this.displayName}] ${this.i18n.noProtyle}`, 3000, "info");
      return;
    }

    const mobile = isMobile();
    const { protyle, scopeEl } = target;
    const selectedText = fromButton ? "" : this.getEditorSelectedText(scopeEl);
    const existingElement = this.getSearchBoxElement(target);
    const docId = protyle.block.rootID || "";
    const notebookId = protyle.notebookId || "";
    const path = protyle.path || "";

    if (!existingElement) {
      const container = document.createElement("div");
      container.className = `${CLASS_NAME}${mobile ? ` ${CLASS_NAME}--mobile` : ""}`;

      if (mobile) {
        const editorEl = document.querySelector("#editor");
        if (!editorEl) {
          console.warn("no editor container found");
          return;
        }
        editorEl.insertAdjacentElement("afterend", container);
      } else {
        scopeEl.appendChild(container);
      }

      // 构造即挂载：SearchBox 在构造函数里把实例登记到容器元素上（拿回引用处见 getSearchBox）
      void new SearchBox({
        protyleEl: scopeEl,
        element: container,
        plugin: this.host,
        eventBus: this.eventBus,
        presetText: selectedText,
        docId,
        notebookId,
        path,
        placeholder: (this.i18n as Record<string, string>).searchPlaceholder,
      });
      return;
    }

    const instance = getSearchBox(existingElement);
    if (!instance) return;

    instance.setDocContext({ docId, notebookId, path });

    if (fromButton) {
      instance.resetPosition();
    }

    if (selectedText) {
      instance.setSearchText(selectedText);
    } else {
      instance.focus();
    }
  }
}
