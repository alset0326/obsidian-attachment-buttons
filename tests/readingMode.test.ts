import { describe, expect, it, vi } from "vitest";
import type { App, MarkdownPostProcessorContext } from "obsidian";
import { buildPostProcessor } from "../src/readingMode";

function makeApp(resolved: boolean, openLinkText = vi.fn(), trigger = vi.fn()) {
  return {
    metadataCache: {
      getFirstLinkpathDest: (linkpath: string) => (resolved ? { path: linkpath } : null),
    },
    workspace: {
      openLinkText,
      trigger,
    },
  } as unknown as App;
}

const ctx = { sourcePath: "Test.md" } as unknown as MarkdownPostProcessorContext;

describe("buildPostProcessor", () => {
  it("replaces an internal-link anchor to an attachment with a resolved chip", () => {
    const app = makeApp(true);
    const el = document.createElement("div");
    el.innerHTML = '<a class="internal-link" data-href="sample.pdf" href="sample.pdf">sample.pdf</a>';

    buildPostProcessor(app, () => new Set(["pdf", "docx"]))(el, ctx);

    expect(el.querySelector("a.internal-link")).toBeNull();
    const chip = el.querySelector(".attachment-chip");
    expect(chip).not.toBeNull();
    expect(chip?.querySelector(".file-embed-title")?.textContent).toBe(" sample.pdfPDF");
    expect(chip?.querySelector(".attachment-chip-ext")?.textContent).toBe("PDF");
    expect(chip?.classList.contains("attachment-chip-unresolved")).toBe(false);
  });

  it("replaces an internal-embed span for an attachment with a chip", () => {
    const app = makeApp(true);
    const el = document.createElement("div");
    el.innerHTML = '<span class="internal-embed" src="sample.docx">sample.docx</span>';

    buildPostProcessor(app, () => new Set(["pdf", "docx"]))(el, ctx);

    expect(el.querySelector("span.internal-embed")).toBeNull();
    const chip = el.querySelector(".attachment-chip");
    expect(chip).not.toBeNull();
    expect(chip?.querySelector(".file-embed-title")?.textContent).toBe(" sample.docxDOCX");
    expect(chip?.querySelector(".attachment-chip-ext")?.textContent).toBe("DOCX");
  });

  it("leaves non-attachment links and embeds untouched", () => {
    const app = makeApp(true);
    const el = document.createElement("div");
    el.innerHTML =
      '<a class="internal-link" data-href="Other Note" href="Other Note">Other Note</a>' +
      '<span class="internal-embed" src="sample.png">sample.png</span>';

    buildPostProcessor(app, () => new Set(["pdf", "docx"]))(el, ctx);

    expect(el.querySelector(".attachment-chip")).toBeNull();
    expect(el.querySelector("a.internal-link")).not.toBeNull();
    expect(el.querySelector("span.internal-embed")).not.toBeNull();
  });

  it("marks unresolved attachment targets", () => {
    const app = makeApp(false);
    const el = document.createElement("div");
    el.innerHTML = '<a class="internal-link" data-href="sample.pdf" href="sample.pdf">sample.pdf</a>';

    buildPostProcessor(app, () => new Set(["pdf", "docx"]))(el, ctx);

    const chip = el.querySelector(".attachment-chip");
    expect(chip?.classList.contains("attachment-chip-unresolved")).toBe(true);
  });

  it("opens the target on click", () => {
    const openLinkText = vi.fn();
    const app = makeApp(true, openLinkText);
    const el = document.createElement("div");
    el.innerHTML = '<a class="internal-link" data-href="sample.pdf" href="sample.pdf">sample.pdf</a>';

    buildPostProcessor(app, () => new Set(["pdf", "docx"]))(el, ctx);
    const chip = el.querySelector(".attachment-chip") as HTMLElement;
    chip.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(openLinkText).toHaveBeenCalledWith("sample.pdf", "Test.md", false);
  });
});
