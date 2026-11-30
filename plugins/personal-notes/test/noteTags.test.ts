import { describe, expect, it } from "vitest"
import { QUESTION_BUTTON_LABEL, QUESTION_FILTER_LABEL, QUESTION_TAG, orderNoteTagFilters } from "../src/client/model/noteTags"

describe("筆記標籤篩選排序", () => {
  it("問題標籤固定在最前面，其他標籤依筆數與名稱排序並使用對應名稱", () => {
    const filters = orderNoteTagFilters(new Map([
      ["beta", 4],
      [QUESTION_TAG, 1],
      ["more", 2],
      ["alpha", 4],
    ]))

    expect(filters).toEqual([
      { tag: QUESTION_TAG, count: 1, label: `${QUESTION_FILTER_LABEL}（1）` },
      { tag: "alpha", count: 4, label: "#alpha（4）" },
      { tag: "beta", count: 4, label: "#beta（4）" },
      { tag: "more", count: 2, label: "#more（2）" },
    ])
    expect(QUESTION_BUTTON_LABEL).toBe("❓ 記下問題")
  })

  it("沒有問題標籤時不自行新增問題篩選", () => {
    expect(orderNoteTagFilters(new Map([["心得", 2]])).map((filter) => filter.tag)).toEqual(["心得"])
    expect(orderNoteTagFilters(new Map())).toEqual([])
  })
})
