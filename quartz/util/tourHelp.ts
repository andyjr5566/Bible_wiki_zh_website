// 「使用說明（?）」按鈕的共用屬性與文字。只在這裡定義一次，兩邊都從這裡取用：
// - 電腦版：右下角的浮動按鈕（.bwz-fab），由 wiki-tour 的前端腳本畫出。
// - 手機版：頂端工具列 Aa 右邊的按鈕（.bwz-tour-help），由 site-ux 在伺服器端（建置時）畫出。
// 工具列那顆的點擊由 wiki-tour 的事件委派處理（用 data-tour-help 找到），所以屬性名稱與文字不能各寫一份：
// 兩邊各寫一份的話，改了一邊，另一邊的點擊、無障礙名稱或提示文字就會對不上。
export const TOUR_HELP_BUTTON_ATTR = "data-tour-help"
export const TOUR_HELP_BUTTON_SELECTOR = `[${TOUR_HELP_BUTTON_ATTR}]`
export const TOUR_HELP_TOGGLE_VALUE = "toggle"
export const TOUR_HELP_LABEL = "使用說明（快捷鍵 ?）"

export function tourHelpButtonAttributes(toggle = true) {
  return {
    [TOUR_HELP_BUTTON_ATTR]: toggle ? TOUR_HELP_TOGGLE_VALUE : "true",
    "aria-label": TOUR_HELP_LABEL,
    title: TOUR_HELP_LABEL,
  }
}
