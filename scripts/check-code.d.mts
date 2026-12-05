/** Sources the phone runs: a lookbehind or the flag `v` in a regular expression (comments do not count). */
export function checkPhoneSyntax(text: string): string[]
/** The built web app of the phone (minified, comments kept as they are): the same two. */
export function checkPhoneBundle(text: string): string[]
/** `src/` and, when built, `out/mobile/` of a tree; `requireMobile` – the built web app must be there. */
export function checkTree(root: string, opts?: { requireMobile?: boolean }): { problems: string[]; notes: string[] }
