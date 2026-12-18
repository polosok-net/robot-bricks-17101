/**
 * Copies a text. Where the clipboard is missing or refuses, selects it in `el` and tries the old
 * way; the selection stays, ready to be copied by hand. Never rejects; false when nothing worked.
 */
export async function copyText(text: string, el: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // No clipboard here, or no permission.
  }
  try {
    const picked = getSelection()
    if (!el || !picked) return false
    picked.selectAllChildren(el)
    return document.execCommand('copy')
  } catch {
    return false
  }
}
