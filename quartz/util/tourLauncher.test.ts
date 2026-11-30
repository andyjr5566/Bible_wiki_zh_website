import assert from "node:assert/strict"
import test from "node:test"
import { launcherVisibility, shouldShowLauncher, type TourStatus } from "./tourLauncher"

test("只在導覽尚新且沒有閱讀紀錄時顯示", () => {
  assert.equal(shouldShowLauncher({ status: "new", hasReadingHistory: false }), true)
  assert.equal(shouldShowLauncher({ status: "new", hasReadingHistory: true }), false)
})

test("導覽已開始、完成或略過時不顯示", () => {
  const statuses: TourStatus[] = ["active", "paused", "done", "dismissed"]
  for (const status of statuses) {
    assert.equal(shouldShowLauncher({ status, hasReadingHistory: false }), false)
  }
})

test("從原始儲存字串決定卡片是否顯示", () => {
  assert.equal(launcherVisibility(null, false), "show")
  assert.equal(launcherVisibility(null, true), "hide")

  const cases: Array<[unknown, "show" | "hide"]> = [
    ["new", "show"],
    ["active", "hide"],
    ["paused", "hide"],
    ["done", "hide"],
    ["dismissed", "hide"],
    ["unknown", "show"],
    [1, "show"],
    [null, "show"],
  ]
  for (const [status, expected] of cases) {
    assert.equal(launcherVisibility(JSON.stringify({ status }), false), expected)
  }

  assert.equal(launcherVisibility("{broken", false), "show")
  assert.equal(launcherVisibility("{broken", true), "hide")
  assert.equal(launcherVisibility(null, false, true), "hide")
})
