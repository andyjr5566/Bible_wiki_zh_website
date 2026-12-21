import { appendFile } from "node:fs/promises"
import {
  scanBrokenLinks,
  type BrokenLinkStats,
} from "./contentChecks"

function escapeCommandData(value: string): string {
  return value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")
}

function formatBrokenLinksMarkdown(stats: BrokenLinkStats, scanError?: string): string[] {
  const lines = [
    "## 壞掉的內部連結",
    "",
    `- 壞連結總數：${stats.total}`,
    `- 有壞連結的頁數：${stats.pagesWithBrokenLinks}`,
    `- 不計入：指到 static/ 的連結 ${stats.ignoredStatic} 個（互動網站在建置後才複製進去，正式站上是好的）`,
    "",
    "### 最常見的缺少目標（前 20 名）",
    "",
    "| 目標 | 次數 |",
    "| --- | ---: |",
  ]

  if (stats.byTarget.length === 0) lines.push("| （無） | 0 |")
  for (const item of stats.byTarget) lines.push(`| ${item.target} | ${item.count} |`)

  lines.push("", "### 壞連結最多的頁（前 20 名）", "", "| 頁面 | 次數 |", "| --- | ---: |")
  if (stats.byPage.length === 0) lines.push("| （無） | 0 |")
  for (const item of stats.byPage) lines.push(`| ${item.page} | ${item.count} |`)
  lines.push("", "### 可修復的死連結", "", "| 目標 | 現有頁面 | 頁數 |", "| --- | --- | ---: |")
  if (stats.repairable.length === 0) lines.push("| （無） | | 0 |")
  for (const item of stats.repairable) lines.push(`| ${item.target} | ${item.existingPage} | ${item.pages} |`)
  if (scanError) lines.push("", `掃描錯誤：${scanError}`)
  lines.push("")
  return lines
}

function printBrokenLinkReport(stats: BrokenLinkStats): void {
  console.log(`壞掉的內部連結：共 ${stats.total} 個，分布於 ${stats.pagesWithBrokenLinks} 頁。`)

  console.log("最常見的缺少目標（前 20 名）：")
  if (stats.byTarget.length === 0) console.log("- （無）")
  for (const item of stats.byTarget) console.log(`- ${item.target}：${item.count} 次`)

  console.log("壞連結最多的頁（前 20 名）：")
  if (stats.byPage.length === 0) console.log("- （無）")
  for (const item of stats.byPage) console.log(`- ${item.page}：${item.count} 個`)
  console.log("可修復的死連結：")
  if (stats.repairable.length === 0) console.log("- （無）")
  for (const item of stats.repairable) {
    const message = `${item.target} → ${item.existingPage}（${item.pages} 頁）`
    console.log(`- ${message}`)
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(`::warning title=可修復的死連結::${escapeCommandData(message)}`)
    }
  }
}

async function main(publicDir: string): Promise<void> {
  console.log("建置後內容檢查（只是警告，不會擋部署）")
  let brokenStats: BrokenLinkStats = {
    total: 0,
    pagesWithBrokenLinks: 0,
    ignoredStatic: 0,
    byTarget: [],
    byPage: [],
    repairable: [],
  }
  let scanError: string | undefined
  try {
    brokenStats = await scanBrokenLinks(publicDir)
  } catch (error) {
    scanError = (error as Error).message
    console.error(`無法掃描建置輸出「${publicDir}」：${scanError}`)
  }

  printBrokenLinkReport(brokenStats)
  const brokenSummary = `共 ${brokenStats.total} 個壞掉的內部連結，分布於 ${brokenStats.pagesWithBrokenLinks} 頁（詳見步驟摘要）${scanError ? `；掃描失敗：${scanError}` : ""}`
  console.log(`::warning title=壞掉的內部連結::${escapeCommandData(brokenSummary)}`)

  const markdown = [
    "# 建置後內容檢查",
    "",
    "只是警告，不會擋部署。",
    "",
    ...formatBrokenLinksMarkdown(brokenStats, scanError),
  ].join("\n")

  const summaryPath = process.env.GITHUB_STEP_SUMMARY
  if (summaryPath) {
    try {
      await appendFile(summaryPath, `${markdown}\n`, "utf8")
    } catch (error) {
      console.error(`無法附加 GitHub Actions 步驟摘要：${(error as Error).message}`)
    }
  }

}

const args = process.argv.slice(2)
if (args.length !== 1 || args.some((arg) => arg.startsWith("--"))) {
  console.error("Usage: npx tsx quartz/util/checkContent.ts <publicDir>")
  process.exitCode = 1
} else {
  await main(args[0])
}
