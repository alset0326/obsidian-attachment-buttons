import { describe, expect, it } from "vitest";
import { createChip } from "../src/chip";

describe("createChip", () => {
  it("renders with Obsidian's native file-embed structure", () => {
    const chip = createChip("report.pdf", true);
    expect(chip.classList.contains("attachment-chip")).toBe(true);
    expect(chip.classList.contains("file-embed")).toBe(true);
    expect(chip.classList.contains("mod-generic")).toBe(true);
    expect(chip.classList.contains("internal-embed")).toBe(false);
    expect(chip.querySelector(".file-embed-title")?.textContent).toBe(" report.pdf");
    const icon = chip.querySelector(".file-embed-icon") as HTMLElement;
    expect(icon.dataset.icon).toBe("lucide-file");
    expect(chip.classList.contains("attachment-chip-unresolved")).toBe(false);
  });

  it("marks unresolved targets", () => {
    const chip = createChip("missing.pdf", false);
    expect(chip.classList.contains("attachment-chip-unresolved")).toBe(true);
  });

  it("never lets the browser start a native drag", () => {
    const chip = createChip("report.pdf", true);
    expect(chip.getAttribute("draggable")).toBe("false");
  });
});
