/** 經文問題沿用筆記標籤：不新增資料欄位，舊版筆記與既有同步格式都能直接相容。 */
export const QUESTION_TAG = "問題"
export const QUESTION_BUTTON_LABEL = "❓ 記下問題"
export const QUESTION_FILTER_LABEL = "❓ 我的問題"

export interface NoteTagFilter {
  tag: string
  count: number
  label: string
}

/** 問題篩選固定排第一，其他標籤依筆數由多到少、同數依名稱排序。 */
export function orderNoteTagFilters(counts: ReadonlyMap<string, number>): NoteTagFilter[] {
  return [...counts.entries()]
    .sort(([aTag, aCount], [bTag, bCount]) => {
      if (aTag === QUESTION_TAG) return bTag === QUESTION_TAG ? 0 : -1
      if (bTag === QUESTION_TAG) return 1
      return bCount - aCount || aTag.localeCompare(bTag, "zh-Hant")
    })
    .map(([tag, count]) => ({
      tag,
      count,
      label: tag === QUESTION_TAG ? `${QUESTION_FILTER_LABEL}（${count}）` : `#${tag}（${count}）`,
    }))
}
