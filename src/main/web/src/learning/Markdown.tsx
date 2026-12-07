import { useMemo, type ReactNode } from 'react';
import { highlightLearningJavaSource } from './highlightJava';

const INLINE_PATTERN = /\\(?<escaped>[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e])|(?<!`)(?<ticks>`+)(?<code>[\s\S]*?)(?<!`)\k<ticks>(?!`)|\[(?<label>[^\]\n]+)\]\((?<url>[^\s)]+)\)|(?<strongDelimiter>\*\*|__)(?=\S)(?<strong>.+?)\k<strongDelimiter>|(?<!\*)\*(?=\S)(?<emphasis>[^*\n]+)\*(?!\*)|(?<!\w)_(?=\S)(?<italic>[^_\n]+)_(?!\w)/g;

type CodeProps = { source: string; language?: string; inline?: boolean };

export function HighlightedCode({ source, language, inline = false }: CodeProps) {
  const languageId = language?.trim().toLowerCase();
  const java = languageId === 'java';
  const html = useMemo(() => java ? highlightLearningJavaSource(source) : null, [source, java]);
  const className = [languageId && `language-${languageId}`, java && 'syntax-java', inline && 'inline-code'].filter(Boolean).join(' ');
  return html === null ? <code className={className || undefined}>{source}</code>
    : <code className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function MarkdownLink({ href, children }: { href?: string; children: ReactNode }) {
  let url: URL | undefined;
  try {
    if (href) url = new URL(href);
  } catch {
    return <>{children}</>;
  }
  return url?.protocol === 'http:' || url?.protocol === 'https:'
    ? <a className="markdown-link" href={url.href} target="_blank" rel="noreferrer">{children}</a>
    : <>{children}</>;
}

export function parseInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const { escaped, code, label, url, strong, emphasis, italic } = match.groups!;
    if (escaped !== undefined) {
      nodes.push(escaped);
    } else if (code !== undefined) {
      const singleLine = code.replace(/\r\n?|\n/g, ' ');
      const source = singleLine.startsWith(' ') && singleLine.endsWith(' ') && singleLine.trim()
        ? singleLine.slice(1, -1) : singleLine;
      nodes.push(<HighlightedCode key={match.index} source={source} language="java" inline />);
    } else if (label !== undefined) {
      nodes.push(<MarkdownLink key={match.index} href={url}>{parseInline(label)}</MarkdownLink>);
    } else if (strong !== undefined) {
      nodes.push(<strong key={match.index}>{parseInline(strong)}</strong>);
    } else {
      nodes.push(<em key={match.index}>{parseInline(emphasis ?? italic)}</em>);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function Markdown({ markdown, className }: { markdown: string; className?: string }) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const nodes: ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listStart: number | undefined;
  let index = 0;
  let key = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(' ').trim();
    if (text) {
      nodes.push(<p key={`p-${key++}`}>{parseInline(text)}</p>);
    }
    paragraph = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    const List = listStart === undefined ? 'ul' : 'ol';
    nodes.push(<List key={`list-${key++}`} start={listStart}>
      {listItems.map((item, itemIndex) => <li key={itemIndex}>{parseInline(item)}</li>)}
    </List>);
    listItems = [];
    listStart = undefined;
  };

  while (index < lines.length) {
    const line = lines[index];
    const fence = /^```([\w-]+)?\s*$/.exec(line.trim());
    if (fence) {
      flushParagraph();
      flushList();
      const language = fence[1];
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index].trim())) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      nodes.push(
        <pre key={`pre-${key++}`}>
          <HighlightedCode source={code.join('\n')} language={language} />
        </pre>
      );
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      const content = parseInline(heading[2].trim());
      if (level === 1) {
        nodes.push(<h1 key={`h-${key++}`}>{content}</h1>);
      } else if (level === 2) {
        nodes.push(<h2 key={`h-${key++}`}>{content}</h2>);
      } else {
        nodes.push(<h3 key={`h-${key++}`}>{content}</h3>);
      }
      index += 1;
      continue;
    }

    const listItem = /^\s*(?:[-+*]|(\d+)\.)\s+(.*)$/.exec(line);
    if (listItem) {
      flushParagraph();
      const start = listItem[1] === undefined ? undefined : Number(listItem[1]);
      if (listItems.length && (listStart === undefined) !== (start === undefined)) flushList();
      if (!listItems.length) listStart = start;
      listItems.push(listItem[2]);
      index += 1;
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      index += 1;
      continue;
    }

    flushList();
    paragraph.push(line.trim());
    index += 1;
  }

  flushParagraph();
  flushList();

  return <div className={className ? `statement-markdown ${className}` : 'statement-markdown'}>{nodes}</div>;
}
