import { Keymap, Menu, setIcon } from "obsidian";
import type { App } from "obsidian";
import { parseLinkTarget } from "./attachment";

// Where clicking a PDF button opens it. Set from settings by main.ts;
// module-level so every click path (links, embeds, both modes) shares it.
let pdfOpensExternally = false;

export function setPdfOpensExternally(value: boolean): void {
  pdfOpensExternally = value;
}

// Whether chips get the styled look (colored per-type icon, centered name,
// extension pill) or the plain native button. Set from settings by main.ts;
// module-level so every render path (links, embeds, both modes) shares it.
let styledButtons = true;

export function setStyledButtons(value: boolean): void {
  styledButtons = value;
}

// Chips carry a file-type category (the color accent, mapped to theme
// colors in styles.css via data-attachment-category) and a per-extension
// icon — every extension gets its own file-* icon, purely for visual
// variety. Each icon name must exist in Obsidian's bundled lucide set.
const FILE_TYPES: Record<string, { category: string; icon: string }> = {
  pdf: { category: "pdf", icon: "lucide-file-text" },
  doc: { category: "document", icon: "lucide-file-pen" },
  docx: { category: "document", icon: "lucide-file-type-2" },
  ppt: { category: "presentation", icon: "lucide-file-chart-pie" },
  pptx: { category: "presentation", icon: "lucide-file-chart-column" },
  xls: { category: "spreadsheet", icon: "lucide-file-spreadsheet" },
  xlsx: { category: "spreadsheet", icon: "lucide-file-chart-column-increasing" },
  csv: { category: "spreadsheet", icon: "lucide-file-bar-chart" },
  zip: { category: "archive", icon: "lucide-file-archive" },
  "7z": { category: "archive", icon: "lucide-file-box" },
  rar: { category: "archive", icon: "lucide-file-stack" },
  tar: { category: "archive", icon: "lucide-file-input" },
  gz: { category: "archive", icon: "lucide-file-down" },
  mp3: { category: "audio", icon: "lucide-file-audio" },
  wav: { category: "audio", icon: "lucide-file-audio-2" },
  m4a: { category: "audio", icon: "lucide-file-music" },
  flac: { category: "audio", icon: "lucide-file-headphone" },
  ogg: { category: "audio", icon: "lucide-file-volume" },
  mp4: { category: "video", icon: "lucide-file-video" },
  webm: { category: "video", icon: "lucide-file-video-2" },
  mov: { category: "video", icon: "lucide-file-video-camera" },
  mkv: { category: "video", icon: "lucide-file-play" },
};

// Mirrors Obsidian's native generic file embed (span.file-embed.mod-generic >
// .file-embed-title > .file-embed-icon + " name") so the base look comes from
// Obsidian's own CSS and follows any theme. internal-embed is deliberately
// NOT added — Obsidian's embed loader scans for that class. On top of the
// native base, when the styled look is on (layout and colors live in
// styles.css, all scoped to .attachment-chip-styled): the icon sits at the
// left edge, the name is centered in its own span, and an uppercase extension
// pill sits at the right edge — icon and pill share the category's accent.
export function createChip(
  label: string,
  resolved: boolean,
  ext: string | null = null,
): HTMLElement {
  const chip = document.createElement("span");
  chip.className =
    "file-embed mod-generic attachment-chip" + (resolved ? "" : " attachment-chip-unresolved");
  chip.setAttribute("draggable", "false");

  const title = document.createElement("span");
  title.className = "file-embed-title";
  chip.append(title);

  const icon = document.createElement("span");
  icon.className = "file-embed-icon";

  if (!styledButtons) {
    setIcon(icon, "lucide-file");
    title.append(icon, document.createTextNode(" " + label));
    return chip;
  }

  chip.classList.add("attachment-chip-styled");
  const type = ext ? FILE_TYPES[ext] : undefined;
  if (type) chip.dataset.attachmentCategory = type.category;
  setIcon(icon, type ? type.icon : "lucide-file");

  const name = document.createElement("span");
  name.className = "attachment-chip-name";
  name.textContent = " " + label;
  title.append(icon, name);

  if (ext) {
    const pill = document.createElement("span");
    pill.className = "attachment-chip-ext";
    pill.textContent = ext.toUpperCase();
    title.append(pill);
  }

  return chip;
}

export function openTarget(app: App, target: string, sourcePath: string, evt: MouseEvent): void {
  const { linkpath, ext } = parseLinkTarget(target);
  if (pdfOpensExternally && ext === "pdf") {
    const file = app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath);
    if (file) {
      // Same internal call Obsidian's "Open in default app" menu item uses.
      (app as unknown as { openWithDefaultApp(path: string): void }).openWithDefaultApp(file.path);
      return;
    }
    // Unresolved: fall through to Obsidian's default link handling.
  }
  void app.workspace.openLinkText(target, sourcePath, Keymap.isModEvent(evt));
}

export function wireContextMenu(
  chip: HTMLElement,
  app: App,
  target: string,
  sourcePath: string,
): void {
  chip.addEventListener("contextmenu", (evt) => {
    evt.preventDefault();
    evt.stopPropagation();
    const menu = new Menu();
    // Same internal handler Obsidian's editor uses for link right-clicks:
    // adds Open in new tab / Open to the right / Rename, then fires the
    // "file-menu" event with source "link-context-menu" for other plugins.
    const handled = (app.workspace as unknown as {
      handleLinkContextMenu(menu: Menu, linktext: string, sourcePath: string): boolean;
    }).handleLinkContextMenu(menu, target, sourcePath);
    if (handled) menu.showAtMouseEvent(evt);
  });
}
