// adapted from ICTTJ src/shared/json.ts @ 09aa5a3 (stripBom)
/** Text without a leading byte order mark (U+FEFF: a JSON file saved in Notepad), which `JSON.parse` rejects. */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}
