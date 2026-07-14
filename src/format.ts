import { isAttachment } from "./attachment";

// Normalizes a note's blank lines:
// 1. Different field types (headings, content, attachment lines, opaque
//    blocks like code fences / frontmatter) are separated by exactly one
//    blank line — added when missing, collapsed when multiple.
// 2. A line holding several attachments is split so each starts its own
//    line, with no blank line inside the group. Attachments already
//    separated by blank lines keep a single blank line.
// Lines inside code fences and frontmatter are never touched.

type UnitType = "heading" | "attachment" | "content" | "opaque";

interface Unit {
  type: UnitType;
  lines: string[];
  blanksBefore: number;
  // Split off from the same original line — never separated by a blank.
  tight: boolean;
}

const ATTACH_TOKEN_RE = /!?\[\[([^\[\]\n]+)\]\]/g;
const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})/;
const FENCE_CLOSE_RE = /^\s*(`{3,}|~{3,})\s*$/;
const HEADING_RE = /^#{1,6}\s/;

function startsWithAttachment(line: string, enabled: ReadonlySet<string>): boolean {
  const m = /^!?\[\[([^\[\]\n]+)\]\]/.exec(line.trim());
  return !!m && isAttachment(m[1], enabled);
}

function hasAttachmentToken(line: string, enabled: ReadonlySet<string>): boolean {
  ATTACH_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTACH_TOKEN_RE.exec(line))) {
    if (isAttachment(m[1], enabled)) return true;
  }
  return false;
}

// "x [[a.pdf]] [[b.pdf]] y" -> ["x [[a.pdf]]", "[[b.pdf]] y"]: split before
// every attachment token after the first. Non-attachment [[links]] are not
// split points.
function splitAttachments(line: string, enabled: ReadonlySet<string>): string[] {
  ATTACH_TOKEN_RE.lastIndex = 0;
  const cuts: number[] = [];
  let count = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTACH_TOKEN_RE.exec(line))) {
    if (!isAttachment(m[1], enabled)) continue;
    count++;
    if (count >= 2) cuts.push(m.index);
  }
  if (cuts.length === 0) return [line];
  const pieces: string[] = [];
  let prev = 0;
  for (const cut of cuts) {
    pieces.push(line.slice(prev, cut));
    prev = cut;
  }
  pieces.push(line.slice(prev));
  return pieces.map((p) => p.trim()).filter((p) => p !== "");
}

export function formatNote(text: string, enabled: ReadonlySet<string>): string {
  const hadTrailingNewline = text.endsWith("\n");
  const lines = text.split("\n");
  if (hadTrailingNewline) lines.pop();

  const units: Unit[] = [];
  let blanks = 0;

  const push = (type: UnitType, unitLines: string[], tight = false) => {
    const last = units[units.length - 1];
    // Adjacent plain lines form one content unit (a paragraph, a list…)
    // and are never pulled apart.
    if (type === "content" && last?.type === "content" && blanks === 0 && !tight) {
      last.lines.push(...unitLines);
    } else {
      units.push({ type, lines: unitLines, blanksBefore: blanks, tight });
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

    if (HEADING_RE.test(line)) {
      push("heading", [line]);
      i++;
      continue;
    }

    splitAttachments(line, enabled).forEach((piece, idx) => {
      push(startsWithAttachment(piece, enabled) ? "attachment" : "content", [piece], idx > 0);
    });
    i++;
  }

  const out: string[] = [];
  units.forEach((unit, idx) => {
    if (idx > 0) {
      const prev = units[idx - 1];
      const sameType = unit.type === prev.type;
      const keepTight =
        sameType && (unit.type === "attachment" || unit.type === "content");
      // An attachment line directly under a line that itself carries an
      // attachment continues that group — the shape splitting produces.
      const groupTight =
        unit.type === "attachment" &&
        unit.blanksBefore === 0 &&
        hasAttachmentToken(prev.lines[prev.lines.length - 1], enabled);
      // Same-type attachment/content units keep their original grouping
      // (collapsed to at most one blank); every other boundary is exactly
      // one blank line.
      const sep =
        unit.tight || groupTight ? 0 : keepTight ? Math.min(unit.blanksBefore, 1) : 1;
      for (let k = 0; k < sep; k++) out.push("");
    }
    out.push(...unit.lines);
  });

  return out.join("\n") + (hadTrailingNewline ? "\n" : "");
}
