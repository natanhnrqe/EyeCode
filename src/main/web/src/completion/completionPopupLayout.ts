import type { CompletionGeometry } from './protocol';

const EDGE = 8;
const CARET_GAP = 3;

export function completionPopupLayout({ anchor, caretTop, editorBounds }: CompletionGeometry, viewportWidth: number, viewportHeight: number) {
  const leftEdge = Math.max(0, editorBounds.left) + EDGE;
  const rightEdge = Math.min(viewportWidth, editorBounds.right) - EDGE;
  const topEdge = Math.max(0, editorBounds.top) + EDGE;
  const bottomEdge = Math.min(viewportHeight, editorBounds.bottom) - EDGE;
  const availableWidth = Math.max(0, rightEdge - leftEdge);
  const width = Math.min(availableWidth, 780, Math.max(244, Math.round(availableWidth * .66)));
  const targetHeight = Math.min(352, Math.max(0, Math.round((bottomEdge - topEdge) * .64)));
  const belowCaret = Math.max(topEdge, anchor.top + CARET_GAP);
  const aboveCaret = Math.min(bottomEdge, caretTop - CARET_GAP);
  const below = Math.max(0, bottomEdge - belowCaret);
  const above = Math.max(0, aboveCaret - topEdge);
  const opensAbove = below < Math.min(targetHeight, 186) && above > below;
  const maxHeight = Math.min(targetHeight, opensAbove ? above : below);

  return {
    left: Math.min(Math.max(leftEdge, anchor.left), rightEdge - width),
    top: opensAbove ? aboveCaret : belowCaret,
    width,
    maxHeight,
    listMaxHeight: Math.min(192, maxHeight < 82 ? maxHeight : Math.floor(maxHeight * .60)),
    opensAbove
  };
}
