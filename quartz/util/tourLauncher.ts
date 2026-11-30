// 首頁導覽卡的顯示規則（U-32）：只給導覽還沒開始、也沒有閱讀紀錄的人。
export const TOUR_STATUSES = ["new", "active", "paused", "done", "dismissed"] as const
export type TourStatus = (typeof TOUR_STATUSES)[number]

export function shouldShowLauncher({
  status,
  hasReadingHistory,
}: {
  status: TourStatus
  hasReadingHistory: boolean
}): boolean {
  return status === "new" && !hasReadingHistory
}
