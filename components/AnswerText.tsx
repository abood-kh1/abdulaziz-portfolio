import type { ReactNode } from "react";

// Renders the small Markdown subset the assistant writes (paragraphs, "-"/"1." lists, **bold**, `code`, [text](url))
// as React elements. Nothing is injected as HTML. A link is clickable only when its href is one the server approved
// (the response's `links`); any other link is shown as its text.

type Block = { kind: "p"; lines: string[] } | { kind: "ul" | "ol"; items: string[]; start: number } | { kind: "h"; text: string };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,2})[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,4}\s+(.*)$/;

export function parseAnswer(text: string): Block[] {
  const blocks: Block[] = [];
  const last = () => blocks[blocks.length - 1];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      if (last()?.kind === "p") blocks.push({ kind: "p", lines: [] });
      continue;
    }
    const h = line.match(HEADING);
    const b = line.match(BULLET);
    const n = line.match(NUMBERED);
    if (h) blocks.push({ kind: "h", text: h[1] });
    else if (b || n) {
      const kind = b ? "ul" : "ol";
      const item = b ? b[1] : (n as RegExpMatchArray)[2];
      const prev = last();
      if (prev?.kind === kind) prev.items.push(item);
      else blocks.push({ kind, items: [item], start: n ? Number(n[1]) : 1 });
    } else {
      const prev = last();
      // A line indented under a list item continues it.
      if ((prev?.kind === "ul" || prev?.kind === "ol") && /^\s{2,}/.test(raw)) prev.items[prev.items.length - 1] += ` ${line.trim()}`;
      else if (prev?.kind === "p") prev.lines.push(line.trim());
      else blocks.push({ kind: "p", lines: [line.trim()] });
    }
  }
  return blocks.filter((b) => (b.kind === "p" ? b.lines.length > 0 : true));
}

const INLINE = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|(?<![*\w])\*([^*\n]+)\*(?![*\w])/g;

export function inline(text: string, allowed: ReadonlySet<string> = new Set()): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const key = `${m.index}`;
    if (m[1] !== undefined) out.push(<strong key={key}>{m[1]}</strong>);
    else if (m[2] !== undefined) out.push(<code key={key}>{m[2]}</code>);
    else if (m[3] !== undefined)
      out.push(
        allowed.has(m[4]) && /^https:\/\//.test(m[4]) ? (
          <a key={key} className="ak-inline-link" href={m[4]} target="_blank" rel="noopener noreferrer nofollow">
            <bdi>{m[3].replace(/^https?:\/\//, "").replace(/\/$/, "")}</bdi>
          </a>
        ) : (
          m[3]
        ),
      );
    else out.push(<em key={key}>{m[5]}</em>);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

// "([text](url))" reads better without the extra brackets.
const BRACKETED_LINK = /[(（]\s*(\[[^\]]+\]\([^)\s]+\))\s*[)）]/g;

/** Hrefs of the Markdown links in an answer. */
export const linkHrefs = (text: string) => new Set([...text.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)].map((m) => m[1]));

/** Stable keys: position-derived strings that never change for a rendered answer (blocks are never reordered). */
const keyed = <T,>(list: T[], prefix: string) => list.map((value, n) => ({ value, key: `${prefix}${n}` }));

export default function AnswerText({ text, allowed }: { text: string; allowed?: ReadonlySet<string> }) {
  const md = (s: string) => inline(s, allowed);
  return (
    <>
      {keyed(parseAnswer(text.replace(BRACKETED_LINK, "$1")), "b").map(({ value: b, key }) => {
        if (b.kind === "h") return <p key={key} className="ak-h">{md(b.text)}</p>;
        if (b.kind === "p")
          return (
            <p key={key}>
              {keyed(b.lines, `${key}l`).map(({ value: l, key: lk }, n) => (
                <span key={lk}>
                  {n > 0 && <br />}
                  {md(l)}
                </span>
              ))}
            </p>
          );
        const items = keyed(b.items, `${key}i`).map(({ value: it, key: ik }) => <li key={ik}>{md(it)}</li>);
        return b.kind === "ul" ? <ul key={key}>{items}</ul> : <ol key={key} start={b.start}>{items}</ol>;
      })}
    </>
  );
}
