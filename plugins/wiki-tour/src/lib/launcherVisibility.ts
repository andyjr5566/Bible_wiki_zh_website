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
