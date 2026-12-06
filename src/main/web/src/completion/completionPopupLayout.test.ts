import { describe, expect, it } from 'vitest';
import { completionPopupLayout } from './completionPopupLayout';

const editorBounds = { left: 456, top: 85, right: 1333, bottom: 686 };

describe('completionPopupLayout', () => {
  it('reduces the popup and keeps it inside the editor when the dock gets narrower', () => {
    const geometry = { anchor: { left: 800, top: 197 }, caretTop: 178, editorBounds };
    const wide = completionPopupLayout(geometry, 1920, 1040);
    const narrow = completionPopupLayout({ ...geometry, editorBounds: { ...editorBounds, right: 885 } }, 1920, 1040);

    expect(narrow.width).toBeLessThan(wide.width);
    expect(narrow.left).toBeGreaterThan(editorBounds.left);
    expect(narrow.left + narrow.width).toBeLessThan(885);
  });

  it('anchors above the caret when the lower edge of the dock is close', () => {
    const layout = completionPopupLayout({ anchor: { left: 520, top: 670 }, caretTop: 652, editorBounds }, 1920, 1040);

    expect(layout.opensAbove).toBe(true);
    expect(layout.top).toBeLessThan(652);
    expect(layout.top - layout.maxHeight).toBeGreaterThan(editorBounds.top);
  });

  it('bounds the list to the space left in a short editor', () => {
    const layout = completionPopupLayout({
      anchor: { left: 520, top: 156 },
      caretTop: 137,
      editorBounds: { ...editorBounds, bottom: 215 }
    }, 1920, 1040);

    expect(layout.opensAbove).toBe(false);
    expect(layout.top + layout.maxHeight).toBeLessThan(215);
    expect(layout.listMaxHeight).toBeLessThanOrEqual(layout.maxHeight);
  });
});
