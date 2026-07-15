import { Keymap, Menu, setIcon } from "obsidian";
import type { App } from "obsidian";
import { parseLinkTarget } from "./attachment";

// Where clicking a PDF button opens it. Set from settings by main.ts;
// module-level so every click path (links, embeds, both modes) shares it.
let pdfOpensExternally = false;

export function setPdfOpensExternally(value: boolean): void {
  pdfOpensExternally = value;
}

// Mirrors Obsidian's native generic file embed (div.file-embed.mod-generic >
// .file-embed-title > .file-embed-icon + " name") so chips are styled by
// Obsidian's own CSS and look identical to the original button in any theme.
// internal-embed is deliberately NOT added — Obsidian's embed loader scans
// for that class.
export function createChip(label: string, resolved: boolean): HTMLElement {
  const chip = document.createElement("span");
  chip.className =
    "file-embed mod-generic attachment-chip" + (resolved ? "" : " attachment-chip-unresolved");
  chip.setAttribute("draggable", "false");

  const title = document.createElement("span");
  title.className = "file-embed-title";

  const icon = document.createElement("span");
  icon.className = "file-embed-icon";
  setIcon(icon, "lucide-file");

  title.append(icon, document.createTextNode(" " + label));
  chip.append(title);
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
