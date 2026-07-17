import { Component } from "obsidian";
import type { App, Plugin, TFile } from "obsidian";
import { IMAGE_EXTS } from "./attachment";
import { createChip, wireContextMenu } from "./chip";
import { makeEmbedDraggable } from "./drag";

// Obsidian's (undocumented) embed registry maps file extensions to the
// component creators that render embeds — the PDF viewer, audio/video
// players, image embeds. Registering our own creator means Obsidian's native
// embed machinery (block layout for embeds alone on a line, source reveal
// with the widget below while editing, Reading-mode hydration) renders OUR
// button as the embed content, in both modes, with no competing preview.
interface EmbedCtx {
  containerEl: HTMLElement;
  linktext?: string;
  sourcePath?: string;
}
type EmbedCreator = (ctx: EmbedCtx, file: TFile, subpath?: string) => Component;

interface EmbedRegistry {
  embedByExtension: Record<string, EmbedCreator>;
  // registerExtension THROWS if the extension already has a creator, so
  // every override must unregister first.
  registerExtension(ext: string, creator: EmbedCreator): void;
  unregisterExtension(ext: string): void;
}

class ChipEmbed extends Component {
  constructor(
    readonly app: App,
    readonly ctx: EmbedCtx,
    readonly file: TFile,
  ) {
    super();
    // Build the DOM here, not in loadFile: Obsidian constructs embed
    // components in some states (e.g. the widget shown below the revealed
    // source while editing) without calling loadFile — native embed
    // components also build their DOM in the constructor.
    const target = ctx.linktext ?? file.path;
    const sourcePath = ctx.sourcePath ?? "";
    const chip = createChip(file.name, true, file.extension.toLowerCase());
    wireContextMenu(chip, app, target, sourcePath);
    // Click-to-open (Reading mode) and drag (Live Preview) are both handled
    // inside the drag controller, which suppresses the browser's trailing
    // click after a handled pointer sequence.
    makeEmbedDraggable(chip, app, target, sourcePath, file);
    ctx.containerEl.replaceChildren(chip);
  }

  loadFile(): void {}
}

export interface EmbedTakeover {
  // Take over exactly the given extensions, restoring everything else.
  apply(exts: ReadonlySet<string>): void;
  // Restore the registry exactly as found.
  restore(): void;
}

export function createEmbedTakeover(plugin: Plugin): EmbedTakeover | null {
  try {
    const registry = (plugin.app as unknown as { embedRegistry: EmbedRegistry }).embedRegistry;
    if (!registry?.embedByExtension) throw new Error("embedRegistry not found");
    const chipCreator: EmbedCreator = (ctx, file) => new ChipEmbed(plugin.app, ctx, file);
    const replaced = new Map<string, EmbedCreator>();
    const added = new Set<string>();

    const restore = () => {
      for (const [ext, creator] of replaced) {
        registry.unregisterExtension(ext);
        registry.registerExtension(ext, creator);
      }
      for (const ext of added) registry.unregisterExtension(ext);
      replaced.clear();
      added.clear();
    };

    const apply = (exts: ReadonlySet<string>) => {
      restore();
      for (const ext of exts) {
        // Markdown, canvas, and image embeds always stay native.
        if (ext === "md" || ext === "canvas" || IMAGE_EXTS.has(ext)) continue;
        const existing = registry.embedByExtension[ext];
        if (existing) {
          replaced.set(ext, existing);
          registry.unregisterExtension(ext);
        } else {
          added.add(ext);
        }
        registry.registerExtension(ext, chipCreator);
      }
    };

    return { apply, restore };
  } catch (e) {
    // Never let registry interop break plugin load — link chips still work,
    // only embed takeover is lost.
    console.error("attachment-buttons: embed registry takeover failed", e);
    return null;
  }
}
