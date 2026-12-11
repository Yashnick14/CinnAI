/** Present assistant emphasis as plain text while retaining lists and arithmetic. */
export function assistantPlainText(text: string) {
  return text
    .replace(/\\\*/g, "*")
    .replace(/\*{2,}/g, "")
    .replace(/(^|\s)\*([^*\n]+\S)\*(?=\s|[.,:;!?)]|$)/g, "$1$2")
    .replace(/^(\s*)\*\s+/gm, "$1• ");
}
