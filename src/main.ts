import { Plugin } from "obsidian";
import { formatNote } from "./format";
import { livePreviewExtension } from "./livePreview";
import { createEmbedTakeover } from "./nativeEmbeds";
import type { EmbedTakeover } from "./nativeEmbeds";
import { buildPostProcessor } from "./readingMode";
import { AttachmentButtonsSettingTab, DEFAULT_SETTINGS, sanitizeExtensions } from "./settings";
import type { AttachmentButtonsSettings } from "./settings";

export default class AttachmentButtonsPlugin extends Plugin {
  settings: AttachmentButtonsSettings = { ...DEFAULT_SETTINGS };
  private extSet: ReadonlySet<string> = new Set();
  private takeover: EmbedTakeover | null = null;

  getExtensions = (): ReadonlySet<string> => this.extSet;

  async onload() {
    await this.loadSettings();

    this.takeover = createEmbedTakeover(this);
    this.takeover?.apply(this.extSet);
    this.register(() => this.takeover?.restore());

    this.registerEditorExtension(livePreviewExtension(this.app, this.getExtensions));
    this.registerMarkdownPostProcessor(buildPostProcessor(this.app, this.getExtensions));
    this.addSettingTab(new AttachmentButtonsSettingTab(this.app, this));

    this.addCommand({
      id: "format-note",
      name: "Format note: normalize blank lines",
      // check-style callback: with the setting off, the command is hidden
      // from the palette and an assigned hotkey does nothing.
      editorCheckCallback: (checking, editor) => {
        if (!this.settings.formatCommand) return false;
        if (!checking) {
          const before = editor.getValue();
          const after = formatNote(before, this.extSet);
          if (after !== before) {
            // One replaceRange = one undo step.
            editor.replaceRange(after, { line: 0, ch: 0 }, editor.offsetToPos(before.length));
          }
        }
        return true;
      },
    });
  }

  async loadSettings() {
    const data = (await this.loadData()) as Partial<AttachmentButtonsSettings> | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(data ?? {}) };
    // Drop types we never handle here (pdf has its own toggle; md, canvas,
    // and images are never buttons) — older or hand-edited saves may list them.
    this.settings.extensions = sanitizeExtensions(this.settings.extensions);
    this.extSet = this.computeExtSet();
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.extSet = this.computeExtSet();
    this.takeover?.apply(this.extSet);
    // Already-open notes hold embed widgets built with the previous
    // renderers; rebuild every markdown view so the change applies now.
    this.rebuildMarkdownViews();
  }

  private computeExtSet(): ReadonlySet<string> {
    const set = new Set(this.settings.extensions);
    if (this.settings.pdfButtons) set.add("pdf");
    else set.delete("pdf");
    return set;
  }

  private rebuildMarkdownViews() {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      void (leaf as unknown as { rebuildView?: () => Promise<void> }).rebuildView?.();
    }
  }
}
