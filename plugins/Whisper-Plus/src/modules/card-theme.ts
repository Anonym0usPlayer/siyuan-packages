import { logging } from "../logger";

/**
 * 卡片主题（白色浮雕风格，基于胭脂方案）
 *
 * 不是另起一套配色：卡片模式仍让 Whisper 的 `data-whisper-appearance="blush"` 生效，
 * 保留胭脂的主色阶梯、卡片语义色、PDF 高亮等全套变量；这里只通过
 * `data-whisper-card` 叠加白色的表面/画布与浮雕阴影，配色细节参考写味 white。
 *
 * 两档强度：
 * - `data-whisper-card="soft"`：柔和卡片，白色画布上的白色浮雕。
 * - `data-whisper-card="emphasis"`：卡片突出，白色画布上加重描边与多层投影，让白色面板更醒目。
 *
 * 卡片结构参考 notion-theme（写味 Savor）的 White 纯白配色：不改变思源的布局间距变量，
 * 而是在编辑区/侧栏的内层内容容器上做圆角（16px）+ 1px 深灰描边 + 双层投影。
 * 面板节点来自 siyuan 仓库 `app/src/assets/template/app/index.tpl` 的 `#layouts` 与
 * `app/src/assets/scss/business/_layout.scss` 的 `.layout__center` / `.layout__dock*`。
 *
 * 以插件注入样式的方式提供，主题目录零改动；随浅吟主题启停，暗黑模式不生效。
 */
const STYLE_ID = "whisper-card-theme-style";

const CSS = `
/* 卡片主题：在胭脂方案之上做白色浮雕微调（参考写味 white） */
html[data-theme-mode="light"][data-whisper-card] {
  /* 卡片面与画布均纯白；描边与阴影统一冷蓝灰，靠描边和投影让白卡片自然浮起 */
  --b3-theme-background: #ffffff;
  --b3-theme-surface: #ffffff;
  --b3-theme-surface-light: rgba(255, 255, 255, 0.92);
  --b3-theme-surface-lighter: #dce6f0;
  --b3-border-color: #dce6f0;
  --b3-body-background: #ffffff;
  /* 关闭窗口左上角的彩色光晕，保持背景纯白 */
  --b3-body-background-hl-opacity: 0;
  --b3-theme-background-light: #f2f6fb;
  --b3-list-hover: #eaf2fa;
  --b3-dock-shadow-color: rgba(24, 58, 94, 0.1);

  /* 主色阶梯、卡片语义色、PDF 高亮、光晕色全部继承胭脂，不做覆盖 */

  /* 参考写味 white 的代码块、行内链接与标注色板 */
  --b3-protyle-code-background: #f3f7fb;
  --b3-protyle-inline-link-color: #2383e2;
  --b3-highlight-background: #fff3b0;
  --b3-highlight-current-background: #f5c451;
  --b3-font-background1: #f1f1ef;
  --b3-font-background2: #f8f8f7;
  --b3-font-background3: #fdebec;
  --b3-font-background4: #ebf1f5;
  --b3-font-background5: #eee0da;
  --b3-font-background6: #fadec9;
  --b3-font-background7: #fbf3db;
  --b3-font-background8: #edf3ec;
  --b3-font-background9: #e6f3f5;
  --b3-font-background10: #e7f3f8;
  --b3-font-background11: #f6f3f9;
  --b3-font-background12: #faf1f5;
  --b3-font-background13: #fce8e6;

  /* 参考 notion-theme White：1px 深灰描边 + 近/远两层投影，卡片圆角 16px */
  --wh-card-radius: 16px;
  --wh-card-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.07),
    0 1px 3px rgba(0, 0, 0, 0.08),
    0 8px 20px rgba(0, 0, 0, 0.08);
}

/* 卡片突出：画布保持纯白，描边和阴影加重，白卡片与画布的边界更醒目 */
html[data-theme-mode="light"][data-whisper-card="emphasis"] {
  --b3-body-background: #ffffff;
  --b3-theme-background-light: #ebf2fa;
  --b3-theme-surface-light: rgba(255, 255, 255, 0.96);
  --b3-theme-surface-lighter: #c9dbee;
  --b3-border-color: #c2d5ea;
  --b3-list-hover: #dfeafa;
  --b3-dock-shadow-color: rgba(24, 58, 94, 0.22);

  /* 突出：同款结构，描边与投影加深加厚 */
  --wh-card-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.13),
    0 1px 3px rgba(0, 0, 0, 0.1),
    0 8px 20px rgba(0, 0, 0, 0.14),
    0 16px 32px -8px rgba(0, 0, 0, 0.14);
}

/*
 * 桌面端卡片：参考 notion-theme（写味 Savor）的 White 方案。
 * 不调整思源的布局间距变量，而是在真正的内容容器上做圆角卡片：
 * - 侧栏外层 .layout__dock* 透明，圆角、背景与阴影交给内层 > .fn__flex；
 * - 编辑区 .layout__center > .fn__flex 直接作为主卡片，顶部留 1px 外边距，
 *   让外描边不被 #layouts 的 overflow 裁掉（notion-theme 用内侧顶部描边，
 *   但实测子内容会盖住 inset 阴影，改为留白更稳妥）。
 */
html[data-theme-mode="light"][data-whisper-card] body:not(.body--mobile, .body--window) #layouts {
  .layout__center {
    border-radius: var(--wh-card-radius);
    box-shadow: none;
  }

  .layout__dockl:not(.layout--float),
  .layout__dockr:not(.layout--float),
  .layout__dockb:not(.layout--float) {
    border-radius: var(--wh-card-radius);
    background-color: transparent;
    box-shadow: none;
  }

  .layout__dockl:not(.layout--float) > .fn__flex,
  .layout__dockr:not(.layout--float) > .fn__flex,
  .layout__dockb:not(.layout--float) > .fn__flex {
    border-radius: var(--wh-card-radius);
    background-color: var(--b3-theme-background);
    box-shadow: var(--wh-card-shadow);
    margin: 1px 3px 8px;
  }
}

html[data-theme-mode="light"][data-whisper-card] body:not(.body--mobile, .body--window, .body--toolbar-hide) #layouts {
  .layout__center > .fn__flex,
  .layout__center > .fn__flex-column > .fn__flex {
    border-radius: var(--wh-card-radius);
    background-color: var(--b3-theme-background);
    box-shadow: var(--wh-card-shadow);
    margin: 1px 2px 8px;
    overflow: hidden;
  }
}

/* 隐藏顶栏（工具栏融合）时结构不同，卡片改挂在 .layout-tab-container 上 */
html[data-theme-mode="light"][data-whisper-card] body.body--toolbar-hide:not(.body--mobile, .body--window) #layouts {
  .layout__center .layout-tab-container {
    border-radius: var(--wh-card-radius);
    box-shadow: var(--wh-card-shadow);
    margin: 1px 2px 8px;
  }
}
`;

/** 卡片主题样式注入（主题配套模块，随浅吟主题启停） */
export class CardTheme {
  init(): void {
    if (document.getElementById(STYLE_ID)) {
      return;
    }
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
    logging.log("Card theme style injected");
  }

  destroy(): void {
    document.getElementById(STYLE_ID)?.remove();
  }
}
