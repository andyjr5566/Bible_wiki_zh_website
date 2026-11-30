import { describe, expect, it } from "vitest"
import { shouldShowLauncher } from "../src/lib/launcherVisibility"

describe("shouldShowLauncher", () => {
  it("只在導覽尚新且沒有閱讀紀錄時顯示", () => {
    expect(shouldShowLauncher({ status: "new", hasReadingHistory: false })).toBe(true)
    expect(shouldShowLauncher({ status: "new", hasReadingHistory: true })).toBe(false)
  })

  it("導覽已開始、完成或略過時不顯示", () => {
    for (const status of ["active", "paused", "done", "dismissed"] as const) {
      expect(shouldShowLauncher({ status, hasReadingHistory: false })).toBe(false)
    }
  })
})
