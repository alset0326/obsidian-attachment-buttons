import { afterEach, describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { openTarget, setPdfOpensExternally } from "../src/chip";

function makeApp(resolved: boolean) {
  const openLinkText = vi.fn();
  const openWithDefaultApp = vi.fn();
  const app = {
    metadataCache: {
      getFirstLinkpathDest: (linkpath: string) => (resolved ? { path: linkpath } : null),
    },
    workspace: { openLinkText },
    openWithDefaultApp,
  } as unknown as App;
  return { app, openLinkText, openWithDefaultApp };
}

const click = () => new MouseEvent("click");

afterEach(() => setPdfOpensExternally(false));

describe("openTarget", () => {
  it("opens in Obsidian by default", () => {
    const { app, openLinkText, openWithDefaultApp } = makeApp(true);
    openTarget(app, "sample.pdf", "Test.md", click());
    expect(openLinkText).toHaveBeenCalledWith("sample.pdf", "Test.md", false);
    expect(openWithDefaultApp).not.toHaveBeenCalled();
  });

  it("opens PDFs with the system default app when enabled", () => {
    setPdfOpensExternally(true);
    const { app, openLinkText, openWithDefaultApp } = makeApp(true);
    openTarget(app, "dir/sample.pdf|alias", "Test.md", click());
    expect(openWithDefaultApp).toHaveBeenCalledWith("dir/sample.pdf");
    expect(openLinkText).not.toHaveBeenCalled();
  });

  it("leaves non-PDF attachments in Obsidian even when enabled", () => {
    setPdfOpensExternally(true);
    const { app, openLinkText, openWithDefaultApp } = makeApp(true);
    openTarget(app, "sample.docx", "Test.md", click());
    expect(openLinkText).toHaveBeenCalledWith("sample.docx", "Test.md", false);
    expect(openWithDefaultApp).not.toHaveBeenCalled();
  });

  it("falls back to Obsidian for unresolved PDFs", () => {
    setPdfOpensExternally(true);
    const { app, openLinkText, openWithDefaultApp } = makeApp(false);
    openTarget(app, "missing.pdf", "Test.md", click());
    expect(openLinkText).toHaveBeenCalledWith("missing.pdf", "Test.md", false);
    expect(openWithDefaultApp).not.toHaveBeenCalled();
  });
});
