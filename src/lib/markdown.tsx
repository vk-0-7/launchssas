import type { ReactNode } from "react";
import { anchor, safeHref } from "./markdown-text";

export { headings, plainText, readingMinutes, safeHref } from "./markdown-text";

/**
 * A small Markdown renderer for blog articles. It builds React elements
 * (never raw HTML), so article text cannot inject markup or scripts.
 *
 * Blocks: ## / ### headings (a single # becomes ## since the page has the
 * H1), paragraphs, - and 1. lists, > quotes, ``` code, --- rules and
 * ![alt](src) images on their own line. Inline: **bold**, *italic*,
 * `code` and [text](url).
 */

const INLINE =
  /(\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/;

export function inline(text: string, key = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      out.push(rest);
      break;
    }
    if (match.index) out.push(rest.slice(0, match.index));
    const k = `${key}-${n++}`;
    const [whole, , bold, star, under, code, label, href] = match;
    if (bold) out.push(<strong key={k}>{inline(bold, k)}</strong>);
    else if (star ?? under)
      out.push(<em key={k}>{inline(star ?? under!, k)}</em>);
    else if (code) out.push(<code key={k}>{code}</code>);
    else if (label) {
      const safe = safeHref(href!);
      const external = !!safe && /^https?:/.test(safe);
      out.push(
        safe ? (
          <a
            key={k}
            href={safe}
            {...(external
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
          >
            {inline(label, k)}
          </a>
        ) : (
          label
        ),
      );
    }
    rest = rest.slice(match.index + whole.length);
  }
  return out;
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  const key = () => `b${blocks.length}`;
  const isBlockStart = (line: string) =>
    /^(#{1,3}\s|>|```|[-*]\s|\d+\.\s|---\s*$|!\[)/.test(line.trim());

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const text = heading[2]!.replace(/\s+#+$/, "");
      const Tag = heading[1]!.length === 3 ? "h3" : "h2";
      blocks.push(
        <Tag key={key()} id={anchor(text)}>
          {inline(text, key())}
        </Tag>,
      );
      i++;
      continue;
    }
    if (trimmed.startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```"))
        code.push(lines[i++]!);
      i++;
      blocks.push(
        <pre key={key()}>
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    if (/^---\s*$/.test(trimmed)) {
      blocks.push(<hr key={key()} />);
      i++;
      continue;
    }
    const image = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(trimmed);
    if (image) {
      const src = safeHref(image[2]!);
      if (src && /^https?:|^\//.test(src))
        blocks.push(
          <figure key={key()}>
            {/* Article images come from anywhere: a plain <img> on purpose. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={image[1]} loading="lazy" />
            {image[1] ? <figcaption>{image[1]}</figcaption> : null}
          </figure>,
        );
      i++;
      continue;
    }
    if (trimmed.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">"))
        quote.push(lines[i++]!.trim().replace(/^>\s?/, ""));
      blocks.push(
        <blockquote key={key()}>
          <p>{inline(quote.join(" "), key())}</p>
        </blockquote>,
      );
      continue;
    }
    const ordered = /^\d+\.\s/.test(trimmed);
    if (ordered || /^[-*]\s/.test(trimmed)) {
      const items: string[] = [];
      const marker = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      while (i < lines.length && marker.test(lines[i]!.trim()))
        items.push(lines[i++]!.trim().replace(marker, ""));
      const k = key();
      const children = items.map((item, n) => (
        <li key={n}>{inline(item, `${k}-${n}`)}</li>
      ));
      blocks.push(
        ordered ? <ol key={k}>{children}</ol> : <ul key={k}>{children}</ul>,
      );
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      (paragraph.length === 0 || !isBlockStart(lines[i]!))
    )
      paragraph.push(lines[i++]!.trim());
    blocks.push(<p key={key()}>{inline(paragraph.join(" "), key())}</p>);
  }
  return <>{blocks}</>;
}
