// 「是不是首頁」只在這個檔案定義一次。
// 原本這個判斷散在書卷選擇器、首頁入口、首頁導覽卡與早期腳本裡（都寫成 slug === "index" || slug === ""），
// 集中之後，首頁的網址規則如果改了，只要改這裡，各外掛會一起跟著改，不會漏掉其中一處。
// 注意：這裡只管「首頁」這個語意；Head.tsx、backNav.ts、pageMeta.ts 等地方的 "index" 比對意思不同，不在此統一。

/**
 * 這個 slug 是不是首頁：首頁的 slug 是 "index"，根目錄輸出時也可能是空字串。
 * undefined／null 回傳 false（不是首頁）。早期腳本需要分辨「還不知道」（<body> 還沒出現），
 * 要自己先檢查 undefined，不能只靠這個函式。
 */
export function isHomeSlug(slug: string | undefined | null): boolean {
  return slug === "index" || slug === ""
}
