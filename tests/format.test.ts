import { describe, expect, it } from "vitest";
import { formatNote, mapOffsetByContent, minimalReplacement } from "../src/format";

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
  it("splits two attachments on one line with a blank between", () => {
    expect(fmt("[[a.pdf]] [[b.zip]]")).toBe("[[a.pdf]]\n\n[[b.zip]]");
  });

  it("splits embeds too", () => {
    expect(fmt("![[a.pdf]] ![[b.mp3]]")).toBe("![[a.pdf]]\n\n![[b.mp3]]");
  });

  it("separates text from an attachment on the same line with a blank", () => {
    expect(fmt("some text [[a.pdf]]")).toBe("some text\n\n[[a.pdf]]");
    expect(fmt("[[a.pdf]] some text")).toBe("[[a.pdf]]\n\nsome text");
  });

  it("fully separates mixed text and attachments by field type", () => {
    expect(fmt("intro [[a.pdf]] mid [[b.zip]] tail")).toBe(
      "intro\n\n[[a.pdf]]\n\nmid\n\n[[b.zip]]\n\ntail",
    );
  });

  it("separates every field in a text-plus-attachments line", () => {
    expect(fmt("text [[a.pdf]] [[b.zip]]")).toBe("text\n\n[[a.pdf]]\n\n[[b.zip]]");
  });

  it("ignores attachment tokens inside inline code", () => {
    expect(fmt("and inline code `[[a.pdf]]`")).toBe("and inline code `[[a.pdf]]`");
    expect(fmt("text `[[a.pdf]]` and [[b.zip]]")).toBe("text `[[a.pdf]]` and\n\n[[b.zip]]");
  });

  it("does not split lines whose links are not enabled types", () => {
    expect(fmt("text with ![[img.png]] inline")).toBe("text with ![[img.png]] inline");
    expect(fmt("see [[Some Note]] here")).toBe("see [[Some Note]] here");
  });

  it("never splits list items, quotes, or table rows", () => {
    expect(fmt("- see [[a.pdf]] here")).toBe("- see [[a.pdf]] here");
    expect(fmt("> quoted [[a.pdf]]")).toBe("> quoted [[a.pdf]]");
    expect(fmt("| c1 | [[a.pdf]] |")).toBe("| c1 | [[a.pdf]] |");
  });

  it("never splits headings", () => {
    expect(fmt("# Title [[a.pdf]]")).toBe("# Title [[a.pdf]]");
  });

  it("adds blanks between adjacent attachment lines", () => {
    expect(fmt("[[a.pdf]]\n[[b.zip]]\n[[c.docx]]")).toBe("[[a.pdf]]\n\n[[b.zip]]\n\n[[c.docx]]");
  });

  it("collapses blanks between attachment lines to one", () => {
    expect(fmt("[[a.pdf]]\n\n\n[[b.zip]]")).toBe("[[a.pdf]]\n\n[[b.zip]]");
  });

  it("does not split note links", () => {
    expect(fmt("[[Note One]] [[Note Two]]")).toBe("[[Note One]] [[Note Two]]");
  });

  it("respects the enabled extension set", () => {
    expect(formatNote("[[a.weird]] [[b.weird]]", new Set(["weird"]))).toBe(
      "[[a.weird]]\n\n[[b.weird]]",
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

describe("formatNote — tokens that are not real links", () => {
  it("ignores tokens in double-backtick code spans", () => {
    expect(fmt("``[[a.pdf]]`` text")).toBe("``[[a.pdf]]`` text");
  });

  it("still splits after an unclosed backtick (not a code span)", () => {
    expect(fmt("`unclosed [[a.pdf]]")).toBe("`unclosed\n\n[[a.pdf]]");
  });

  it("splits a link between two code spans", () => {
    expect(fmt("`a` [[b.zip]] `c`")).toBe("`a`\n\n[[b.zip]]\n\n`c`");
  });

  it("ignores escaped links", () => {
    expect(fmt("\\[[a.pdf]] stays inline")).toBe("\\[[a.pdf]] stays inline");
    expect(fmt("\\![[a.pdf]] stays inline")).toBe("\\![[a.pdf]] stays inline");
  });

  it("ignores tokens inside inline %% comments %%", () => {
    expect(fmt("%% [[a.pdf]] %% visible")).toBe("%% [[a.pdf]] %% visible");
  });

  it("never touches multi-line %% comment blocks", () => {
    const block = "%%\n[[a.pdf]] [[b.zip]]\n\n\ntext [[c.docx]]\n%%";
    expect(fmt(block)).toBe(block);
  });

  it("never splits indented code blocks", () => {
    expect(fmt("    [[a.pdf]] [[b.zip]]")).toBe("    [[a.pdf]] [[b.zip]]");
    expect(fmt("\t[[a.pdf]] code")).toBe("\t[[a.pdf]] code");
  });

  it("keeps a trailing block ID with its attachment", () => {
    expect(fmt("[[a.pdf]] ^ref1")).toBe("[[a.pdf]] ^ref1");
    expect(fmt("text [[a.pdf]] ^ref1")).toBe("text\n\n[[a.pdf]] ^ref1");
  });

  it("never splits checkbox items or callouts", () => {
    expect(fmt("- [ ] task with [[a.pdf]]")).toBe("- [ ] task with [[a.pdf]]");
    expect(fmt("> [!note] see [[a.pdf]]")).toBe("> [!note] see [[a.pdf]]");
  });

  it("splits around non-ASCII text", () => {
    expect(fmt("文档 [[a.pdf]] 结束")).toBe("文档\n\n[[a.pdf]]\n\n结束");
  });

  it("handles non-ASCII filenames and aliases", () => {
    expect(fmt("介绍 [[文档/简历.pdf|我的简历]] 附件 [[файл.zip]]")).toBe(
      "介绍\n\n[[文档/简历.pdf|我的简历]]\n\n附件\n\n[[файл.zip]]",
    );
    expect(fmt("[[文档.pdf]] ^ref-1")).toBe("[[文档.pdf]] ^ref-1");
  });

  it("leaves an unclosed fence opaque to the end", () => {
    expect(fmt("```\ncode [[a.pdf]] [[b.zip]]")).toBe("```\ncode [[a.pdf]] [[b.zip]]");
  });

  it("handles ~~~ fences and language tags", () => {
    const f = "~~~python\n[[a.pdf]] [[b.zip]]\n~~~";
    expect(fmt(f)).toBe(f);
  });
});

describe("formatNote — every fixture is idempotent", () => {
  const fixtures = [
    "# A\n## B\n\n\ntext [[a.pdf]] [[b.zip]]\n\n\n\n[[c.docx]]\n- l1\n- l2",
    "text `[[a.pdf]]` and [[b.zip]]",
    "``[[a.pdf]]`` text",
    "`unclosed [[a.pdf]]",
    "\\[[a.pdf]] stays",
    "%% [[a.pdf]] %% visible [[b.zip]]",
    "%%\n[[a.pdf]] [[b.zip]]\n%%\nafter [[c.docx]]",
    "    [[a.pdf]] [[b.zip]]",
    "[[a.pdf]] ^ref1\ntext",
    "- [ ] task [[a.pdf]]\n> quote [[b.zip]]\n| t | [[c.docx]] |",
    "文档 [[a.pdf]] 结束 [[b.zip]]",
    "---\ntitle: x\n---\n# H\n[[a.pdf]] [[b.zip]] tail ^id-1",
    "intro [[a.pdf]] mid [[b.zip]] tail",
  ];

  it.each(fixtures.map((f, i) => [i, f] as const))("fixture %i", (_i, f) => {
    const once = fmt(f);
    expect(fmt(once)).toBe(once);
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

describe("minimalReplacement", () => {
  const apply = (before: string, r: { from: number; to: number; insert: string } | null) =>
    r === null ? before : before.slice(0, r.from) + r.insert + before.slice(r.to);

  it("returns null for equal texts", () => {
    expect(minimalReplacement("same", "same")).toBeNull();
  });

  it("replaces only the changed middle", () => {
    const r = minimalReplacement("aaa X bbb", "aaa Y bbb");
    expect(r).toEqual({ from: 4, to: 5, insert: "Y" });
  });

  it("handles pure insertion and pure deletion", () => {
    expect(apply("ab", minimalReplacement("ab", "aXb"))).toBe("aXb");
    expect(apply("aXb", minimalReplacement("aXb", "ab"))).toBe("ab");
  });

  it("handles changes at the very start and end", () => {
    expect(apply("Xbc", minimalReplacement("Xbc", "Ybc"))).toBe("Ybc");
    expect(apply("abX", minimalReplacement("abX", "abY"))).toBe("abY");
  });

  it("never splits surrogate pairs (emoji)", () => {
    const before = "a 😀 b";
    const after = "a 😁 b";
    const r = minimalReplacement(before, after)!;
    expect(apply(before, r)).toBe(after);
    // the replacement must cover whole code points
    expect(before.charCodeAt(r.from)).not.toBeGreaterThanOrEqual(0xdc00);
  });

  it("reproduces the formatted result for every formatter fixture", () => {
    const inputs = [
      "# A\n## B\n\n\ntext [[a.pdf]] [[b.zip]]\n\n\n\n[[c.docx]]\n- l1\n- l2",
      "intro [[a.pdf]] mid [[b.zip]] tail",
      "text `[[a.pdf]]` and [[b.zip]]",
      "---\ntitle: x\n---\n# H\n[[a.pdf]] [[b.zip]]",
      "unchanged plain text",
    ];
    for (const before of inputs) {
      const after = fmt(before);
      expect(apply(before, minimalReplacement(before, after))).toBe(after);
    }
  });
});

describe("mapOffsetByContent", () => {
  it("is identity when nothing changed", () => {
    expect(mapOffsetByContent("abc def", "abc def", 5)).toBe(5);
  });

  it("follows content through a split", () => {
    const before = "text [[a.pdf]] tail";
    const after = "text\n\n[[a.pdf]]\n\ntail";
    // offset of "a.pdf" start in each
    expect(mapOffsetByContent(before, after, before.indexOf("a.pdf"))).toBe(
      after.indexOf("a.pdf"),
    );
    // offset of "tail" start
    expect(mapOffsetByContent(before, after, before.indexOf("tail"))).toBe(
      after.indexOf("tail"),
    );
  });

  it("follows content through blank-line collapsing", () => {
    const before = "para one\n\n\n\npara two";
    const after = "para one\n\npara two";
    expect(mapOffsetByContent(before, after, before.indexOf("two"))).toBe(
      after.indexOf("two"),
    );
  });

  it("clamps whitespace-only prefixes and document edges", () => {
    expect(mapOffsetByContent("\n\nabc", "abc", 1)).toBe(0);
    expect(mapOffsetByContent("abc", "abc\n", 3)).toBe(3);
    expect(mapOffsetByContent("abc", "abc", 99)).toBe(3);
  });
});

// Shared fixture pool for property tests: every interesting shape in one list.
const PROPERTY_FIXTURES = [
  "# A\n## B\n\n\ntext [[a.pdf]] [[b.zip]]\n\n\n\n[[c.docx]]\n- l1\n- l2",
  "intro [[a.pdf]] mid [[b.zip]] tail",
  "text `[[a.pdf]]` and [[b.zip]]",
  "%% [[a.pdf]] %% visible [[b.zip]]",
  "%%\n[[a.pdf]]\n%%\nafter [[c.docx]]",
  "    [[a.pdf]] [[b.zip]]",
  "[[a.pdf]] ^ref1\ntext [[b.zip]] ^ref-2",
  "文档 [[a.pdf]] 结束 [[b.zip]]",
  "😀 emoji [[a.pdf]] 😀 tail",
  "---\ntitle: x\n---\n# H\n[[a.pdf]] [[b.zip]]",
  "[[a.pdf]]",
  "[[a.pdf]]\ntext at end",
  "start\n```\nfence [[a.pdf]]\n```\n[[b.zip]]",
  "",
  "\n\n\n",
  "---\nunclosed frontmatter",
];

describe("formatNote — invariants over all fixtures", () => {
  const stripWs = (s: string) => s.replace(/\s+/g, "");

  it.each(PROPERTY_FIXTURES.map((f, i) => [i, f] as const))(
    "never alters non-whitespace content (fixture %i)",
    (_i, f) => {
      expect(stripWs(fmt(f))).toBe(stripWs(f));
    },
  );

  it.each(PROPERTY_FIXTURES.map((f, i) => [i, f] as const))(
    "is idempotent (fixture %i)",
    (_i, f) => {
      const once = fmt(f);
      expect(fmt(once)).toBe(once);
    },
  );

  it.each(PROPERTY_FIXTURES.map((f, i) => [i, f] as const))(
    "minimal replacement reproduces the result (fixture %i)",
    (_i, f) => {
      const after = fmt(f);
      const r = minimalReplacement(f, after);
      const applied = r === null ? f : f.slice(0, r.from) + r.insert + f.slice(r.to);
      expect(applied).toBe(after);
    },
  );
});

describe("mapOffsetByContent — invariants over all fixtures and offsets", () => {
  it.each(PROPERTY_FIXTURES.map((f, i) => [i, f] as const))(
    "maps every content position onto the same character, monotonically (fixture %i)",
    (_i, before) => {
      const after = fmt(before);
      let prev = 0;
      for (let offset = 0; offset <= before.length; offset++) {
        const mapped = mapOffsetByContent(before, after, offset);
        expect(mapped).toBeGreaterThanOrEqual(0);
        expect(mapped).toBeLessThanOrEqual(after.length);
        expect(mapped).toBeGreaterThanOrEqual(prev);
        prev = mapped;
        const ch = before[offset];
        if (ch !== undefined && !/\s/.test(ch)) {
          expect(after[mapped]).toBe(ch);
        }
      }
    },
  );
});

describe("formatNote — more edge shapes", () => {
  it("handles the empty and blank-only documents", () => {
    expect(fmt("")).toBe("");
    expect(fmt("\n\n\n")).toBe("\n");
  });

  it("handles an attachment as the only line, first line, and last line", () => {
    expect(fmt("[[a.pdf]]")).toBe("[[a.pdf]]");
    expect(fmt("[[a.pdf]]\ntext")).toBe("[[a.pdf]]\n\ntext");
    expect(fmt("text\n[[a.pdf]]")).toBe("text\n\n[[a.pdf]]");
  });

  it("separates a fence directly followed by an attachment", () => {
    expect(fmt("```\ncode\n```\n[[a.pdf]]")).toBe("```\ncode\n```\n\n[[a.pdf]]");
  });

  it("treats unclosed frontmatter as plain content, not an opaque block", () => {
    expect(fmt("---\nnot frontmatter [[a.pdf]]")).toBe("---\nnot frontmatter\n\n[[a.pdf]]");
  });

  it("splits around full-width (ideographic) spaces", () => {
    expect(fmt("文档　[[a.pdf]]　结束")).toBe("文档\n\n[[a.pdf]]\n\n结束");
  });

  it("keeps content intact for CRLF documents", () => {
    const out = fmt("# T\r\n\r\n\r\ntext [[a.pdf]]\r\n");
    expect(out.replace(/\s+/g, "")).toBe("#Ttext[[a.pdf]]");
  });

  it("maps emoji content positions exactly", () => {
    const before = "😀 emoji [[a.pdf]] 😀 tail";
    const after = fmt(before);
    const secondEmoji = before.lastIndexOf("😀");
    const mapped = mapOffsetByContent(before, after, secondEmoji);
    expect(after.slice(mapped, mapped + 2)).toBe("😀");
  });
});
