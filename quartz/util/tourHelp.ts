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
