/** 插件自定义图标 ID（addIcons 注册） */
export const ICON_SEARCH = "iconJCHSSearch";
export const ICON_CASE_SENSITIVE = "iconJCHSCaseSensitive";
export const ICON_WHOLE_WORD = "iconJCHSWholeWord";
export const ICON_PRESERVE_CASE = "iconJCHSPreserveCase";

/** Lucide 描边属性（写在 symbol 内，避免被思源全局 svg { fill } 覆盖） */
const STROKE_ATTRS = `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`;

/** Lucide case-sensitive / whole-word / case-upper（24×24 描边图标） */
const CASE_SENSITIVE_PATHS = `
<path d="m2 16 4.039-9.69a.5.5 0 0 1 .923 0L11 16"/>
<path d="M22 9v7"/>
<path d="M3.304 13h6.392"/>
<circle cx="18.5" cy="12.5" r="3.5"/>
`;

const WHOLE_WORD_PATHS = `
<circle cx="7" cy="12" r="3"/>
<path d="M10 9v6"/>
<circle cx="17" cy="12" r="3"/>
<path d="M14 7v8"/>
<path d="M22 17v1c0 .5-.5 1-1 1H3c-.5 0-1-.5-1-1v-1"/>
`;

/** Lucide case-upper（来源 D:\\Admin\\Downloads\\case-upper.svg） */
const PRESERVE_CASE_PATHS = `
<path d="M15 11h4.5a1 1 0 0 1 0 5h-4a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5h3a1 1 0 0 1 0 5"/>
<path d="m2 16 4.039-9.69a.5.5 0 0 1 .923 0L11 16"/>
<path d="M3.304 13h6.392"/>
`;

/** addIcons 注册用 symbol */
export const PLUGIN_ICON_SYMBOLS = `
<symbol id="${ICON_SEARCH}" viewBox="0 0 24 24"><path fill-rule="evenodd" clip-rule="evenodd" d="M9.29289 1.29289C9.48043 1.10536 9.73478 1 10 1H18C19.6569 1 21 2.34315 21 4V8C21 8.55228 20.5523 9 20 9C19.4477 9 19 8.55228 19 8V4C19 3.44772 18.5523 3 18 3H11V8C11 8.55228 10.5523 9 10 9H5V20C5 20.5523 5.44772 21 6 21H10C10.5523 21 11 21.4477 11 22C11 22.5523 10.5523 23 10 23H6C4.34315 23 3 21.6569 3 20V8C3 7.73478 3.10536 7.48043 3.29289 7.29289L9.29289 1.29289ZM6.41421 7H9V4.41421L6.41421 7ZM20.1716 18.7574C20.6951 17.967 21 17.0191 21 16C21 13.2386 18.7614 11 16 11C13.2386 11 11 13.2386 11 16C11 18.7614 13.2386 21 16 21C17.0191 21 17.967 20.6951 18.7574 20.1716L21.2929 22.7071C21.6834 23.0976 22.3166 23.0976 22.7071 22.7071C23.0976 22.3166 23.0976 21.6834 22.7071 21.2929L20.1716 18.7574ZM13 16C13 14.3431 14.3431 13 16 13C17.6569 13 19 14.3431 19 16C19 17.6569 17.6569 19 16 19C14.3431 19 13 17.6569 13 16Z"/></symbol>
<symbol id="${ICON_CASE_SENSITIVE}" viewBox="0 0 24 24"><g ${STROKE_ATTRS}>${CASE_SENSITIVE_PATHS}</g></symbol>
<symbol id="${ICON_WHOLE_WORD}" viewBox="0 0 24 24"><g ${STROKE_ATTRS}>${WHOLE_WORD_PATHS}</g></symbol>
<symbol id="${ICON_PRESERVE_CASE}" viewBox="0 0 24 24"><g ${STROKE_ATTRS}>${PRESERVE_CASE_PATHS}</g></symbol>
`;

/** 搜索框 toggle：与其它按钮一致，通过 use 引用 sprite */
export const SEARCH_TOGGLE_ICON_CASE = `<svg><use xlink:href="#${ICON_CASE_SENSITIVE}"/></svg>`;
export const SEARCH_TOGGLE_ICON_WHOLE = `<svg><use xlink:href="#${ICON_WHOLE_WORD}"/></svg>`;
export const SEARCH_TOGGLE_ICON_PRESERVE_CASE = `<svg><use xlink:href="#${ICON_PRESERVE_CASE}"/></svg>`;
