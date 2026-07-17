import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createChip, setStyledButtons } from "../src/chip";

// Every extension in the chip's file-type map, with its category and icon.
const KNOWN_EXTENSIONS: Array<[ext: string, category: string, icon: string]> = [
  ["pdf", "pdf", "lucide-file-text"],
  ["doc", "document", "lucide-file-pen"],
  ["docx", "document", "lucide-file-type-2"],
  ["ppt", "presentation", "lucide-file-chart-pie"],
  ["pptx", "presentation", "lucide-file-chart-column"],
  ["xls", "spreadsheet", "lucide-file-spreadsheet"],
  ["xlsx", "spreadsheet", "lucide-file-chart-column-increasing"],
  ["csv", "spreadsheet", "lucide-file-bar-chart"],
  ["zip", "archive", "lucide-file-archive"],
  ["7z", "archive", "lucide-file-box"],
  ["rar", "archive", "lucide-file-stack"],
  ["tar", "archive", "lucide-file-input"],
  ["gz", "archive", "lucide-file-down"],
  ["mp3", "audio", "lucide-file-audio"],
  ["wav", "audio", "lucide-file-audio-2"],
  ["m4a", "audio", "lucide-file-music"],
  ["flac", "audio", "lucide-file-headphone"],
  ["ogg", "audio", "lucide-file-volume"],
  ["mp4", "video", "lucide-file-video"],
  ["webm", "video", "lucide-file-video-2"],
  ["mov", "video", "lucide-file-video-camera"],
  ["mkv", "video", "lucide-file-play"],
];

describe("createChip", () => {
  describe("native structure", () => {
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

    it("keeps the label text unchanged inside the name span", () => {
      const chip = createChip("report.pdf", true, "pdf");
      const name = chip.querySelector(".file-embed-title .attachment-chip-name");
      expect(name?.textContent).toBe(" report.pdf");
    });
  });

  describe("category styling", () => {
    it("adds the styled class when the styled look is on (the default)", () => {
      const chip = createChip("report.pdf", true, "pdf");
      expect(chip.classList.contains("attachment-chip-styled")).toBe(true);
    });

    it("picks the matching icon and category for every known extension", () => {
      for (const [ext, category, iconName] of KNOWN_EXTENSIONS) {
        const chip = createChip(`f.${ext}`, true, ext);
        const icon = chip.querySelector(".file-embed-icon") as HTMLElement;
        expect(icon.dataset.icon, ext).toBe(iconName);
        expect(chip.dataset.attachmentCategory, ext).toBe(category);
      }
    });

    it("gives every known extension its own icon", () => {
      const icons = KNOWN_EXTENSIONS.map(([, , icon]) => icon);
      expect(new Set(icons).size).toBe(icons.length);
    });

    it("puts an uppercase extension pill at the end of the title", () => {
      for (const [ext] of KNOWN_EXTENSIONS) {
        const chip = createChip(`f.${ext}`, true, ext);
        const title = chip.querySelector(".file-embed-title") as HTMLElement;
        expect(title.firstElementChild?.className, ext).toBe("file-embed-icon");
        const pill = title.lastElementChild as HTMLElement;
        expect(pill?.className, ext).toBe("attachment-chip-ext");
        expect(pill?.textContent, ext).toBe(ext.toUpperCase());
      }
    });

    it("gives unknown extensions the generic icon and no category, but still a pill", () => {
      for (const ext of ["epub", "torrent"]) {
        const chip = createChip(`a.${ext}`, true, ext);
        const icon = chip.querySelector(".file-embed-icon") as HTMLElement;
        expect(icon.dataset.icon, ext).toBe("lucide-file");
        expect(chip.dataset.attachmentCategory, ext).toBeUndefined();
        expect(chip.querySelector(".attachment-chip-ext")?.textContent, ext).toBe(
          ext.toUpperCase(),
        );
      }
    });

    it("renders no pill and no category without an extension", () => {
      for (const chip of [
        createChip("no-extension", true), // old two-argument call
        createChip("no-extension", true, null),
        createChip("no-extension", true, ""),
      ]) {
        const icon = chip.querySelector(".file-embed-icon") as HTMLElement;
        expect(icon.dataset.icon).toBe("lucide-file");
        expect(chip.dataset.attachmentCategory).toBeUndefined();
        expect(chip.querySelector(".attachment-chip-ext")).toBeNull();
      }
    });

    it("keeps category, pill, and unresolved marker independent", () => {
      const chip = createChip("missing.mp3", false, "mp3");
      expect(chip.classList.contains("attachment-chip-unresolved")).toBe(true);
      expect(chip.dataset.attachmentCategory).toBe("audio");
      expect(chip.querySelector(".attachment-chip-ext")?.textContent).toBe("MP3");
    });
  });

  describe("plain mode (styled buttons off)", () => {
    beforeEach(() => setStyledButtons(false));
    afterEach(() => setStyledButtons(true));

    it("renders the plain native structure with no styled additions", () => {
      const chip = createChip("report.pdf", true, "pdf");
      expect(chip.classList.contains("attachment-chip-styled")).toBe(false);
      expect(chip.dataset.attachmentCategory).toBeUndefined();
      const icon = chip.querySelector(".file-embed-icon") as HTMLElement;
      expect(icon.dataset.icon).toBe("lucide-file");
      expect(chip.querySelector(".attachment-chip-name")).toBeNull();
      expect(chip.querySelector(".attachment-chip-ext")).toBeNull();
      expect(chip.querySelector(".file-embed-title")?.textContent).toBe(" report.pdf");
    });

    it("still marks unresolved targets", () => {
      const chip = createChip("missing.pdf", false, "pdf");
      expect(chip.classList.contains("attachment-chip-unresolved")).toBe(true);
    });
  });
});
