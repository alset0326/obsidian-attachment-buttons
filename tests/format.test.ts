import { describe, expect, it } from "vitest";
import { formatNote } from "../src/format";

const EXTS = new Set(["pdf", "docx", "zip", "mp3"]);
const fmt = (s: string) => formatNote(s, EXTS);

describe("formatNote — blank lines between fields", () => {
  it("adds a missing blank line between heading and content", () => {
    expect(fmt("# Title\ncontent")).toBe("# Title\n\ncontent");
  });

  it("collapses multiple blank lines to one", () => {
    expect(fmt("# Title\n\n\n\ncontent")).toBe("# Title\n\ncontent");
  });

  it("separates consecutive headings", () => {
    expect(fmt("# A\n## B")).toBe("# A\n\n## B");
  });

  it("separates content from an attachment line", () => {
    expect(fmt("some text\n[[a.pdf]]")).toBe("some text\n\n[[a.pdf]]");
  });

  it("keeps paragraph lines and list items together", () => {
    expect(fmt("line one\nline two\n- a\n- b")).toBe("line one\nline two\n- a\n- b");
  });

  it("keeps separate paragraphs one blank apart", () => {
    expect(fmt("para one\n\n\npara two")).toBe("para one\n\npara two");
  });
});

describe("formatNote — attachment splitting", () => {
  it("splits two attachments on one line without a blank between", () => {
    expect(fmt("[[a.pdf]] [[b.zip]]")).toBe("[[a.pdf]]\n[[b.zip]]");
  });

  it("splits embeds too", () => {
    expect(fmt("![[a.pdf]] ![[b.mp3]]")).toBe("![[a.pdf]]\n![[b.mp3]]");
  });

  it("splits before each later attachment, keeping surrounding text", () => {
    expect(fmt("intro [[a.pdf]] mid [[b.zip]] tail")).toBe("intro [[a.pdf]] mid\n[[b.zip]] tail");
  });

  it("keeps already-adjacent attachment lines tight", () => {
    expect(fmt("[[a.pdf]]\n[[b.zip]]\n[[c.docx]]")).toBe("[[a.pdf]]\n[[b.zip]]\n[[c.docx]]");
  });

  it("collapses blanks between attachment lines to one", () => {
    expect(fmt("[[a.pdf]]\n\n\n[[b.zip]]")).toBe("[[a.pdf]]\n\n[[b.zip]]");
  });

  it("does not split note links", () => {
    expect(fmt("[[Note One]] [[Note Two]]")).toBe("[[Note One]] [[Note Two]]");
  });

  it("respects the enabled extension set", () => {
    expect(formatNote("[[a.weird]] [[b.weird]]", new Set(["weird"]))).toBe(
      "[[a.weird]]\n[[b.weird]]",
    );
    expect(formatNote("[[a.weird]] [[b.weird]]", EXTS)).toBe("[[a.weird]] [[b.weird]]");
  });
});

describe("formatNote — opaque regions", () => {
  it("never touches code fence contents", () => {
    const fence = "```\n[[a.pdf]] [[b.zip]]\n\n\n# not a heading\n```";
    expect(fmt(fence)).toBe(fence);
  });

  it("separates a fence from surrounding content by one blank", () => {
    expect(fmt("text\n```\ncode\n```\nmore")).toBe("text\n\n```\ncode\n```\n\nmore");
  });

  it("keeps frontmatter intact with one blank after it", () => {
    expect(fmt("---\ntitle: x\n---\n\n\n# H")).toBe("---\ntitle: x\n---\n\n# H");
  });
});

describe("formatNote — document shape", () => {
  it("preserves a trailing newline", () => {
    expect(fmt("# T\ncontent\n")).toBe("# T\n\ncontent\n");
  });

  it("drops leading blank lines", () => {
    expect(fmt("\n\n# T")).toBe("# T");
  });

  it("is idempotent", () => {
    const messy = "# A\n## B\n\n\ntext [[a.pdf]] [[b.zip]]\n\n\n\n[[c.docx]]\n- l1\n- l2";
    expect(fmt(fmt(messy))).toBe(fmt(messy));
  });
});
