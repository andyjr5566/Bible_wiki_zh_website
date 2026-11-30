import assert from "node:assert/strict"
import test from "node:test"
import {
  TOUR_HELP_BUTTON_ATTR,
  TOUR_HELP_BUTTON_SELECTOR,
  TOUR_HELP_LABEL,
  TOUR_HELP_TOGGLE_VALUE,
  tourHelpButtonAttributes,
} from "./tourHelp"

test("tour help button shares its selector, accessible label, and toggle action", () => {
  assert.equal(TOUR_HELP_BUTTON_ATTR, "data-tour-help")
  assert.equal(TOUR_HELP_BUTTON_SELECTOR, "[data-tour-help]")
  assert.equal(TOUR_HELP_TOGGLE_VALUE, "toggle")
  assert.deepEqual(tourHelpButtonAttributes(), {
    [TOUR_HELP_BUTTON_ATTR]: TOUR_HELP_TOGGLE_VALUE,
    "aria-label": TOUR_HELP_LABEL,
    title: TOUR_HELP_LABEL,
  })
})

test("tour help open buttons share the accessible label without toggling", () => {
  assert.deepEqual(tourHelpButtonAttributes(false), {
    [TOUR_HELP_BUTTON_ATTR]: "true",
    "aria-label": TOUR_HELP_LABEL,
    title: TOUR_HELP_LABEL,
  })
})
