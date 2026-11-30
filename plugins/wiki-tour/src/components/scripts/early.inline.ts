// 在 <head> 先決定首頁導覽卡是否顯示，避免入口先畫出來、卡片稍後出現時被往下推。
import {
  LAUNCHER_ATTR,
  launcherVisibility,
  LEGACY_TOUR_STORAGE_KEY,
  TOUR_STORAGE_KEY,
} from "../../../../../quartz/util/tourLauncher"
import { hasReading } from "../../../../home-hub/src/lib/readingStorage"

const hasReadingHistory = hasReading()
try {
  const rawState = localStorage.getItem(TOUR_STORAGE_KEY)
  const legacyCompleted = localStorage.getItem(LEGACY_TOUR_STORAGE_KEY) === "1"
  const visibility = launcherVisibility(rawState, hasReadingHistory, legacyCompleted)
  document.documentElement.setAttribute(LAUNCHER_ATTR, visibility)
} catch {
  // 儲存空間被封鎖時不設屬性，讓伺服器輸出的卡片照常顯示。
}
