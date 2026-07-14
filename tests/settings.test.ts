import { describe, expect, it } from "vitest";
import { DEFAULT_EXTENSIONS, parseExtensions } from "../src/settings";

describe("parseExtensions", () => {
  it("splits on commas and whitespace", () => {
    expect(parseExtensions("epub, docx zip\nmp3")).toEqual(["epub", "docx", "zip", "mp3"]);
  });

  it("lowercases and strips leading dots", () => {
    expect(parseExtensions(".EPUB, .DocX")).toEqual(["epub", "docx"]);
  });

  it("removes unsupported types (pdf, markdown, canvas, images)", () => {
    expect(parseExtensions("pdf md canvas png JPG docx zip")).toEqual(["docx", "zip"]);
  });

  it("dedupes and drops junk", () => {
    expect(parseExtensions("zip zip ** () zip")).toEqual(["zip"]);
    expect(parseExtensions("")).toEqual([]);
  });

  it("default list round-trips through its own display format", () => {
    expect(parseExtensions(DEFAULT_EXTENSIONS.join(", "))).toEqual(DEFAULT_EXTENSIONS);
  });
});
