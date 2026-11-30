// 首頁導覽卡的顯示規則（U-32）：只給導覽還沒開始、也沒有閱讀紀錄的人。
export const TOUR_STATUSES = ["new", "active", "paused", "done", "dismissed"] as const
export type TourStatus = (typeof TOUR_STATUSES)[number]

export const TOUR_STORAGE_KEY = "bwz-tour-v2"
export const LEGACY_TOUR_STORAGE_KEY = "wikiTourCompleted"
export const LAUNCHER_ATTR = "data-bwz-launcher"

/** 狀態格式錯誤時沿用導覽載入邏輯的安全預設，讓全站判斷一致。 */
export function normalizeTourStatus(value: unknown): TourStatus {
  return TOUR_STATUSES.includes(value as TourStatus) ? (value as TourStatus) : "new"
}

/** 從儲存原始字串決定首頁卡片是否顯示；沿用狀態損壞與舊版完成標記的載入規則。 */
export function launcherVisibility(
  rawState: string | null,
  hasReadingHistory: boolean,
  legacyCompleted = false,
): "show" | "hide" {
  let status: TourStatus = "new"
  let hasValidState = false
  if (rawState !== null) {
    try {
      const saved: unknown = JSON.parse(rawState)
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        status = normalizeTourStatus((saved as { status?: unknown }).status)
        hasValidState = true
      }
    } catch {
      // 無法解析的舊資料與導覽狀態損壞時一樣，視為尚未開始。
    }
  }
  if (!hasValidState && legacyCompleted) status = "dismissed"
  return shouldShowLauncher({ status, hasReadingHistory }) ? "show" : "hide"
}

export function shouldShowLauncher({
  status,
  hasReadingHistory,
}: {
  status: TourStatus
  hasReadingHistory: boolean
}): boolean {
  return status === "new" && !hasReadingHistory
}
