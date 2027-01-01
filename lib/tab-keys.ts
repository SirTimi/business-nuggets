/**
 * Which tab a key press moves to, in a row of `count` tabs with tab `index`
 * focused. Left and Right wrap round the ends; Home and End jump to them.
 * Any other key is not for the tabs: the answer is null and the key is left alone.
 */
export function nextTabIndex(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight": return (index + 1) % count;
    case "ArrowLeft": return (index - 1 + count) % count;
    case "Home": return 0;
    case "End": return count - 1;
    default: return null;
  }
}
