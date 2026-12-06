import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import type {
  CompletionDetailSection,
  CompletionPopupState,
  MonacoCompletionItem
} from './protocol';
import { JavaExample } from './JavaExample';
import { completionPopupLayout } from './completionPopupLayout';

type Props = {
  state: CompletionPopupState;
  onSelect: (index: number) => void;
  onAccept: () => void;
};

function signature(item: MonacoCompletionItem): { name: string; suffix: string } {
  const value = item.signature || '';
  const index = value.indexOf(item.label);

  if (index >= 0) {
    return {
      name: item.label,
      suffix: value.slice(index + item.label.length)
    };
  }

  return {
    name: item.label,
    suffix: value && value !== item.label ? ` ${value}` : ''
  };
}

function iconName(kind: MonacoCompletionItem['kind']): string {
  if (kind === 'CONSTRUCTOR') return 'method';
  if (kind === 'RECORD' || kind === 'ENUM') return 'class';
  return kind.toLowerCase();
}

function iconUrl(kind: MonacoCompletionItem['kind']): string {
  return new URL(`icons/completion/${iconName(kind)}.svg`, window.location.href).toString();
}

function highlightedLabel(item: MonacoCompletionItem) {
  const matches = new Set(item.matchIndices ?? []);

  return item.label.split('').map((character, index) =>
    matches.has(index)
      ? <mark key={index}>{character}</mark>
      : <span key={index}>{character}</span>
  );
}

/* -------------------------------------------------------------------------- */
/* Detail metadata fallback                                                    */
/* -------------------------------------------------------------------------- */

function splitParameters(source: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (
      character === '<'
      || character === '('
      || character === '['
    ) {
      depth += 1;
      continue;
    }

    if (
      character === '>'
      || character === ')'
      || character === ']'
    ) {
      depth = Math.max(0, depth - 1);
      continue;
    }

    if (character === ',' && depth === 0) {
      result.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }

  const last = source.slice(start).trim();

  if (last) {
    result.push(last);
  }

  return result;
}

function signatureParameters(item: MonacoCompletionItem): Array<{
  name: string;
  type?: string;
}> {
  const value = item.signature ?? '';

  const open = value.indexOf('(');
  const close = value.lastIndexOf(')');

  if (open < 0 || close <= open + 1) {
    return [];
  }

  const rawParameters = value.slice(open + 1, close).trim();

  if (!rawParameters) {
    return [];
  }

  return splitParameters(rawParameters).map(parameter => {
    const normalized = parameter.trim();

    const separator = normalized.lastIndexOf(' ');

    if (separator <= 0) {
      return {
        name: normalized
      };
    }

    return {
      type: normalized.slice(0, separator).trim(),
      name: normalized.slice(separator + 1).trim()
    };
  });
}

function compactSignature(
  item: MonacoCompletionItem,
  maxParameters = 3
): { name: string; suffix: string } {
  const visualSignature = signature(item);
  const open = visualSignature.suffix.indexOf('(');
  const close = visualSignature.suffix.lastIndexOf(')');

  if (open < 0 || close <= open) {
    return visualSignature;
  }

  const parameters = splitParameters(
    visualSignature.suffix.slice(open + 1, close)
  );

  if (parameters.length <= maxParameters) {
    return visualSignature;
  }

  return {
    name: visualSignature.name,
    suffix: `${visualSignature.suffix.slice(0, open + 1)}${parameters
      .slice(0, maxParameters)
      .join(', ')}, …${visualSignature.suffix.slice(close)}`
  };
}

function fallbackDetailSections(item: MonacoCompletionItem): CompletionDetailSection[] {
  const methodLike = item.kind === 'METHOD' || item.kind === 'CONSTRUCTOR';

  if (!methodLike) {
    return [];
  }

  const sections: CompletionDetailSection[] = [];
  const parameters = signatureParameters(item);

  if (parameters.length > 0) {
    sections.push({
      title: 'Parameters',
      entries: parameters.map(parameter => ({
        name: parameter.name,
        type: parameter.type
      }))
    });
  }

  if (item.kind === 'METHOD' && item.returnType) {
    sections.push({
      title: 'Returns',
      entries: [{
        name: item.returnType
      }]
    });
  }

  if (item.kind === 'CONSTRUCTOR') {
    sections.push({
      title: 'Creates',
      entries: [{
        name: item.owner || item.label
      }]
    });
  }

  return sections;
}

const MAX_VISIBLE_DETAIL_ENTRIES = 3;

function DetailSection({ section }: { section: CompletionDetailSection }) {
  const visibleEntries = section.entries.slice(0, MAX_VISIBLE_DETAIL_ENTRIES);
  const hiddenEntries = section.entries.length - visibleEntries.length;

  return (
    <section className="completion-detail-section">
      <h4>{section.title}</h4>

      <div className="completion-detail-entries">
        {visibleEntries.map((entry, index) => (
          <div
            key={`${section.title}-${entry.name}-${index}`}
            className="completion-detail-entry"
          >
            <code>
              {entry.type && (
                <span className="completion-detail-entry-type">
                  {entry.type}{' '}
                </span>
              )}

              {entry.name}
            </code>

            {entry.description && (
              <>
                <span className="completion-detail-separator">—</span>
                <span className="completion-detail-description">
                  {entry.description}
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      {hiddenEntries > 0 && (
        <div className="completion-detail-more">+{hiddenEntries} mais</div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Row                                                                         */
/* -------------------------------------------------------------------------- */

type RowProps = {
  item: MonacoCompletionItem;
  index: number;
  selected: boolean;
  onSelect: (index: number) => void;
  onAccept: () => void;
};

const CompletionRow = memo(function CompletionRow({
  item,
  index,
  selected,
  onSelect,
  onAccept
}: RowProps) {
  const itemSignature = compactSignature(item);

  return (
    <button
      type="button"
      className={`completion-row ${selected ? 'selected' : ''}`}
      role="option"
      aria-selected={selected}
      onMouseEnter={() => onSelect(index)}
      onMouseDown={event => event.preventDefault()}
      onClick={onAccept}
    >
      <img src={iconUrl(item.kind)} alt="" />

      <span className="completion-name" title={item.signature || item.label}>
        <strong>{highlightedLabel(item)}</strong>
        <span>{itemSignature.suffix}</span>
      </span>

      {item.returnType && (
        <span className="completion-return" title={item.returnType}>
          {item.returnType}
        </span>
      )}

      {item.owner && (
        <span className="completion-owner" title={item.owner}>
          {item.owner}
        </span>
      )}
    </button>
  );
});

/* -------------------------------------------------------------------------- */
/* Popup                                                                       */
/* -------------------------------------------------------------------------- */

export function CompletionPopup({
  state,
  onSelect,
  onAccept
}: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const layout = completionPopupLayout(state, window.innerWidth, window.innerHeight);

  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = list?.children[state.selectedIndex] as HTMLElement | undefined;

    if (!list || !selected) {
      return;
    }

    const visibleTop = list.scrollTop;
    const visibleBottom = visibleTop + list.clientHeight;

    const selectedTop = selected.offsetTop;
    const selectedBottom = selectedTop + selected.offsetHeight;

    if (selectedTop < visibleTop) {
      list.scrollTop = selectedTop;
    } else if (selectedBottom > visibleBottom) {
      list.scrollTop = selectedBottom - list.clientHeight;
    }
  }, [state.selectedIndex, state.items, layout.listMaxHeight]);

  const selected = state.items[state.selectedIndex];
  const selectedSignature = selected ? signature(selected) : null;

  const detailSections = useMemo(() => {
    if (!selected) {
      return [];
    }

    if (selected.detailSections?.length) {
      return selected.detailSections;
    }

    return fallbackDetailSections(selected);
  }, [selected]);

  const exampleLabel = selected?.exampleLabel
    || (selected?.kind === 'KEYWORD' ? 'Syntax' : 'Example');

  return (
    <section
      className="completion-popup"
      style={{
        left: layout.left,
        top: layout.top,
        width: layout.width,
        maxHeight: layout.maxHeight,
        transform: layout.opensAbove ? 'translateY(-100%)' : undefined
      }}
      role="listbox"
      aria-label="Sugestões de código"
    >
      <div
        ref={listRef}
        className="completion-list"
        style={{ maxHeight: layout.listMaxHeight }}
      >
        {state.items.map((item, index) => (
          <CompletionRow
            key={`${item.label}-${index}`}
            item={item}
            index={index}
            selected={index === state.selectedIndex}
            onSelect={onSelect}
            onAccept={onAccept}
          />
        ))}
      </div>

      {selected && selectedSignature && layout.maxHeight >= 82 && (
        <footer className="completion-details" key={state.selectedIndex}>
          <div className="completion-detail-header">
            <div className="completion-detail-title">
              {selected.returnType && (
                <span>{selected.returnType}</span>
              )}

              <strong title={selected.signature || selected.label}>
                {selectedSignature.name}
                <span>{selectedSignature.suffix}</span>
              </strong>
            </div>

            {selected.owner && (
              <div className="completion-detail-owner">
                <img
                  src={iconUrl(selected.kind)}
                  alt=""
                />

                <span title={selected.owner}>{selected.owner}</span>
              </div>
            )}
          </div>

          {selected.documentation && (
            <p className="completion-detail-documentation">
              {selected.documentation}
            </p>
          )}

          {detailSections.length > 0 && (
            <div className="completion-detail-sections">
              {detailSections.slice(0, 2).map(section => (
                <DetailSection
                  key={section.title}
                  section={section}
                />
              ))}
            </div>
          )}

          {selected.example && (
            <div className="completion-example">
              <span>{exampleLabel}</span>
              <JavaExample source={selected.example} />
            </div>
          )}
        </footer>
      )}
    </section>
  );
}
