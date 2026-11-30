import assert from "node:assert/strict"
import test from "node:test"
import { shouldShowLauncher, type TourStatus } from "./tourLauncher"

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
