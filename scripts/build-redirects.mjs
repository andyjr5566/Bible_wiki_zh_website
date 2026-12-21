import { mkdir, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { loadInteractiveRegistry } from "../quartz/util/interactiveSitesLoader.ts"

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char])
}

export function redirectHtml(url) {
  const href = escapeHtml(url)
  const scriptUrl = JSON.stringify(url).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")
  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="robots" content="noindex">
  <link rel="canonical" href="${href}">
  <title>這個網頁搬家了</title>
  <script>location.replace(${scriptUrl} + location.search + location.hash)</script>
  <noscript><meta http-equiv="refresh" content="0; url=${href}"></noscript>
</head>
<body><h1>這個網頁搬家了</h1><p><a href="${href}" data-router-ignore>前往新的互動網站</a></p></body>
</html>
`
}

export async function buildRedirects(output, registry = loadInteractiveRegistry()) {
  const root = resolve(output)
  const legacy = join(root, "static", "website")
  await rm(legacy, { recursive: true, force: true })
  await rm(join(root, "static", "interactive-covers"), { recursive: true, force: true })
  const hubPaths = [join(root, "appendix", "website", "index.html"), join(root, "appendix", "website.html")]
  if (!registry.base) {
    // 清單損壞時仍可建置，且不讓舊的入口頁從輸出快取重新出現。
    for (const file of hubPaths) await rm(file, { force: true })
    return 0
  }

  const write = async (file, url) => {
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, redirectHtml(url), "utf8")
  }
  for (const site of registry.sites) {
    await write(join(legacy, ...site.key.split("/"), "dist", "index.html"), site.url)
  }
  // Quartz 資料夾頁使用 index.html；亦保留舊的扁平網址。
  for (const file of hubPaths) await write(file, `${registry.base}/`)
  return registry.sites.length + 2
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const count = await buildRedirects(process.argv[2] ?? "public")
  console.log(`已產生 ${count} 個互動網站轉址頁。`)
}
