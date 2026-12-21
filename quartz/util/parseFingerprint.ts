import { createHash } from "node:crypto"
import { isMap, isScalar, parseDocument } from "yaml"

const linkKeys = new Set(["aliases", "alias", "permalink"])

export function parseFingerprint(
  slugs: readonly string[],
  rawFiles: ReadonlyMap<string, string>,
): string {
  const linkFields: [string, string[]][] = []
  for (const [file, raw] of rawFiles) {
    const frontmatter = raw
      .trimStart()
      .replace(/\r\n/g, "\n")
      .match(/^---[ \t]*\n([\s\S]*?)(?<=\n)---[ \t]*(?:\n|$)/)?.[1]
    if (!frontmatter) continue
    const document = parseDocument(frontmatter)
    if (!isMap(document.contents)) continue
    const fields: string[] = []
    for (const { key, value } of document.contents.items) {
      if (!isScalar(key) || !linkKeys.has(String(key.value)) || !key.range) continue
      const end = value && typeof value === "object" && "range" in value ? value.range : undefined
      fields.push(frontmatter.slice(key.range[0], end?.[2] ?? key.range[2]))
    }
    if (fields.length) linkFields.push([file, fields])
  }
  linkFields.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return createHash("sha256")
    .update(JSON.stringify([[...slugs].sort(), linkFields]))
    .digest("hex")
}
