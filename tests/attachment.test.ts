import { describe, expect, it } from "vitest";
import { isAttachment, parseLinkTarget } from "../src/attachment";
import { DEFAULT_EXTENSIONS } from "../src/settings";

// Mirrors the plugin's effective set: the list plus the PDF toggle (on).
const EXTS = new Set([...DEFAULT_EXTENSIONS, "pdf"]);

describe("parseLinkTarget", () => {
  it("strips alias and subpath", () => {
    expect(parseLinkTarget("dir/file.pdf#page=3|My File")).toEqual({
      linkpath: "dir/file.pdf",
      ext: "pdf",
      name: "file.pdf",
    });
  });

  it("handles bare note names without extension", () => {
    expect(parseLinkTarget("Some Note")).toEqual({
      linkpath: "Some Note",
      ext: null,
      name: "Some Note",
    });
  });

  it("does not treat dots in folder names as extensions", () => {
    expect(parseLinkTarget("v1.2/notes")).toEqual({
      linkpath: "v1.2/notes",
      ext: null,
      name: "notes",
    });
  });

  it("does not treat a leading dot as an extension", () => {
    expect(parseLinkTarget(".hidden")).toEqual({
      linkpath: ".hidden",
      ext: null,
      name: ".hidden",
    });
  });
});

describe("isAttachment", () => {
  it.each(["a.pdf", "docs/a.docx", "b/c.PPTX", "a.xlsx", "a.zip", "a.mp3", "a.mp4"])(
    "true for %s with default extensions",
    (t) => expect(isAttachment(t, EXTS)).toBe(true),
  );

  it("respects the enabled set", () => {
    expect(isAttachment("a.weird", EXTS)).toBe(false);
    expect(isAttachment("a.weird", new Set(["weird"]))).toBe(true);
    expect(isAttachment("a.pdf", new Set(["zip"]))).toBe(false);
  });

  it("always excludes markdown and images, even when listed", () => {
    expect(isAttachment("a.md", new Set(["md"]))).toBe(false);
    expect(isAttachment("a.png", new Set(["png"]))).toBe(false);
  });

  it.each([
    "Note",
    "a.md",
    "a.png",
    "a.JPG",
    "a.jpeg",
    "a.gif",
    "a.svg",
    "a.webp",
    "a.avif",
    "a.bmp",
  ])("false for %s", (t) => expect(isAttachment(t, EXTS)).toBe(false));

  it("handles non-ASCII filenames", () => {
    expect(isAttachment("文档/简历.pdf", EXTS)).toBe(true);
    expect(isAttachment("файл.zip|псевдоним", EXTS)).toBe(true);
    expect(parseLinkTarget("文档/简历.pdf|我的简历")).toEqual({
      linkpath: "文档/简历.pdf",
      ext: "pdf",
      name: "简历.pdf",
    });
  });

  it("uses the real target when an alias is present", () => {
    expect(isAttachment("a.pdf|nice name", EXTS)).toBe(true);
    expect(isAttachment("Some Note|alias.pdf", EXTS)).toBe(false);
  });
});
