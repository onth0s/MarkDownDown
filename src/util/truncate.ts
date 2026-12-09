/**
 * Shared label truncation for route maps and client navigation pills.
 */

export const MAX_NAV_LABEL_LENGTH = 40;

/** Truncate a section label to `max` characters, appending an ellipsis when shortened. */
export function truncateLabel(text: string, max: number = MAX_NAV_LABEL_LENGTH): string {
  return text.length > max ? text.slice(0, max - 3) + '…' : text;
}
