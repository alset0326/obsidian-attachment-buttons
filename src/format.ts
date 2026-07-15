import { isAttachment } from "./attachment";

// Normalizes a note's blank lines:
// 1. Different field types (headings, content, attachment lines, opaque
//    blocks like code fences / frontmatter) are separated by exactly one
//    blank line — added when missing, collapsed when multiple.
// 2. A line mixing enabled attachments with anything else is fully
//    separated: every attachment moves to its own line, and attachments
//    separate from every neighbor — text or another attachment — by one
//    blank line. Links whose type is not enabled in settings (images,
//    notes, unlisted extensions) never trigger splitting, and tokens
//    inside inline code spans are ignored.
// Lines inside code fences and frontmatter are never touched, and heading,
// list, block-quote, and table lines are never split (pulling a link out
// would corrupt their structure).

type UnitType = "heading" | "attachment" | "content" | "opaque";

interface Unit {
  type: UnitType;
  lines: string[];
  blanksBefore: number;
}

const ATTACH_TOKEN_RE = /!?\[\[([^\[\]\n]+)\]\]/g;
const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})/;
const FENCE_CLOSE_RE = /^\s*(`{3,}|~{3,})\s*$/;
const HEADING_RE = /^#{1,6}\s/;
// Structures a split would corrupt: list items, block quotes, table rows,
// and indented code blocks (tab or 4-space).
const NO_SPLIT_RE = /^(\s*([-*+]\s|\d+[.)]\s|>|\|)|\t| {4})/;

// Inline code spans (`...`, ``...``) — attachment tokens inside them are
// plain text, not links. A span opens with a backtick run and closes at the
// next run of the same length.
function codeSpanRanges(line: string): [number, number][] {
  const runs: { start: number; len: number }[] = [];
  const re = /`+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) runs.push({ start: m.index, len: m[0].length });
  const ranges: [number, number][] = [];
  let i = 0;
  while (i < runs.length) {
    let j = i + 1;
    while (j < runs.length && runs[j].len !== runs[i].len) j++;
    if (j < runs.length) {
      ranges.push([runs[i].start, runs[j].start + runs[j].len]);
      i = j + 1;
    } else {
      i++;
    }
  }
  return ranges;
}

// Inline %%...%% comment spans on a single line (pairs of %% markers).
function commentSpanRanges(line: string): [number, number][] {
  const marks: number[] = [];
  const re = /%%/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) marks.push(m.index);
  const ranges: [number, number][] = [];
  for (let i = 0; i + 1 < marks.length; i += 2) ranges.push([marks[i], marks[i + 1] + 2]);
  return ranges;
}

// A piece that is exactly one attachment token, optionally carrying its
// trailing block ID (kept attached by splitLine).
function isAttachmentToken(piece: string, enabled: ReadonlySet<string>): boolean {
  const m = /^!?\[\[([^\[\]\n]+)\]\](\s+\^[A-Za-z0-9-]+)?$/.exec(piece.trim());
  return !!m && isAttachment(m[1], enabled);
}

// "x [[a.pdf]] [[b.pdf]] y" -> ["x", "[[a.pdf]]", "[[b.pdf]]", "y"]:
// every enabled attachment becomes its own piece, surrounding text pieces
// are kept (trimmed). A line with no enabled attachments is not touched.
function splitLine(line: string, enabled: ReadonlySet<string>): string[] {
  ATTACH_TOKEN_RE.lastIndex = 0;
  const skipRanges = [...codeSpanRanges(line), ...commentSpanRanges(line)];
  const pieces: string[] = [];
  let prev = 0;
  let matched = false;
  let m: RegExpExecArray | null;
  while ((m = ATTACH_TOKEN_RE.exec(line))) {
    if (!isAttachment(m[1], enabled)) continue;
    const at = m.index;
    if (skipRanges.some(([s, e]) => at >= s && at < e)) continue;
    // Escaped links (\[[...]] or \![[...]]) are literal text, not links.
    if (at > 0 && line[at - 1] === "\\") continue;
    matched = true;
    const before = line.slice(prev, m.index).trim();
    if (before) pieces.push(before);
    pieces.push(m[0]);
    prev = m.index + m[0].length;
  }
  if (!matched) return [line];
  const tail = line.slice(prev).trim();
  if (tail) {
    // A trailing block ID targets this block — keep it with the attachment
    // so references to it don't silently break.
    if (/^\^[A-Za-z0-9-]+$/.test(tail) && pieces.length > 0) {
      pieces[pieces.length - 1] += " " + tail;
    } else {
      pieces.push(tail);
    }
  }
  return pieces;
}

export function formatNote(text: string, enabled: ReadonlySet<string>): string {
  const hadTrailingNewline = text.endsWith("\n");
  const lines = text.split("\n");
  if (hadTrailingNewline) lines.pop();

  const units: Unit[] = [];
  let blanks = 0;

  const push = (type: UnitType, unitLines: string[]) => {
    const last = units[units.length - 1];
    // Adjacent plain lines form one content unit (a paragraph, a list…)
    // and are never pulled apart.
    if (type === "content" && last?.type === "content" && blanks === 0) {
      last.lines.push(...unitLines);
    } else {
      units.push({ type, lines: unitLines, blanksBefore: blanks });
    }
    blanks = 0;
  };

  let i = 0;

  // Frontmatter is one opaque unit.
  if (lines[0] === "---") {
    let j = 1;
    while (j < lines.length && lines[j] !== "---" && lines[j] !== "...") j++;
    if (j < lines.length) {
      push("opaque", lines.slice(0, j + 1));
      i = j + 1;
    }
  }

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      blanks++;
      i++;
      continue;
    }

    const fence = FENCE_OPEN_RE.exec(line);
    if (fence) {
      const marker = fence[1][0];
      const len = fence[1].length;
      let j = i + 1;
      while (j < lines.length) {
        const close = FENCE_CLOSE_RE.exec(lines[j]);
        if (close && close[1][0] === marker && close[1].length >= len) break;
        j++;
      }
      const end = Math.min(j, lines.length - 1);
      push("opaque", lines.slice(i, end + 1));
      i = end + 1;
      continue;
    }

    // A line with an unpaired %% opens a multi-line comment: opaque until
    // the line that closes it.
    if (((line.match(/%%/g) ?? []).length) % 2 === 1) {
      let j = i + 1;
      while (j < lines.length && ((lines[j].match(/%%/g) ?? []).length) % 2 === 0) j++;
      const end = Math.min(j, lines.length - 1);
      push("opaque", lines.slice(i, end + 1));
      i = end + 1;
      continue;
    }

    if (HEADING_RE.test(line)) {
      push("heading", [line]);
      i++;
      continue;
    }

    if (NO_SPLIT_RE.test(line)) {
      push("content", [line]);
      i++;
      continue;
    }

    for (const piece of splitLine(line, enabled)) {
      push(isAttachmentToken(piece, enabled) ? "attachment" : "content", [piece]);
    }
    i++;
  }

  const out: string[] = [];
  units.forEach((unit, idx) => {
    if (idx > 0) {
      const prev = units[idx - 1];
      const keepTight = unit.type === "content" && prev.type === "content";
      // Adjacent content units keep their original grouping (collapsed to
      // at most one blank); every other boundary — including between two
      // attachments — is exactly one blank line.
      const sep = keepTight ? Math.min(unit.blanksBefore, 1) : 1;
      for (let k = 0; k < sep; k++) out.push("");
    }
    out.push(...unit.lines);
  });

  return out.join("\n") + (hadTrailingNewline ? "\n" : "");
}

export interface Replacement {
  from: number;
  to: number;
  insert: string;
}

// The smallest single replacement that turns `before` into `after`: common
// prefix and suffix are trimmed off (never splitting a surrogate pair).
// Applying only the changed region keeps the editor's cursor and scroll
// position stable. Returns null when the texts are equal.
export function minimalReplacement(before: string, after: string): Replacement | null {
  if (before === after) return null;

  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before[start] === after[start]) start++;
  // If the prefix ends between a surrogate pair, back off to keep it whole.
  const preceding = before.charCodeAt(start - 1);
  if (start > 0 && preceding >= 0xd800 && preceding <= 0xdbff) start--;

  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore--;
    endAfter--;
  }
  // If the suffix starts on a low surrogate, pull it into the change.
  const following = before.charCodeAt(endBefore);
  if (endBefore < before.length && following >= 0xdc00 && following <= 0xdfff) {
    endBefore++;
    endAfter++;
  }

  return { from: start, to: endBefore, insert: after.slice(start, endAfter) };
}

// Maps an offset in `before` to the corresponding offset in `after` by
// counting non-whitespace characters. The formatter only rearranges
// whitespace, so the non-whitespace sequence is identical on both sides —
// this mapping is exact for any position, including inside the changed
// region (where CodeMirror's positional mapping would collapse to the
// region start).
export function mapOffsetByContent(before: string, after: string, offset: number): number {
  const ws = (c: string) => /\s/.test(c);
  let count = 0;
  const limit = Math.min(offset, before.length);
  for (let i = 0; i < limit; i++) {
    if (!ws(before[i])) count++;
  }
  let j = 0;
  let seen = 0;
  while (j < after.length && seen < count) {
    if (!ws(after[j])) seen++;
    j++;
  }
  // If the original position sat ON content (not in whitespace), land on
  // that content: skip the whitespace the formatter may have inserted.
  if (offset < before.length && !ws(before[offset])) {
    while (j < after.length && ws(after[j])) j++;
  }
  return j;
}
