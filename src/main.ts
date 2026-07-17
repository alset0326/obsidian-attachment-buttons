import { EditorView } from "@codemirror/view";
import { Plugin } from "obsidian";
import { setPdfOpensExternally, setStyledButtons } from "./chip";
import { formatNote, mapOffsetByContent, minimalReplacement } from "./format";
import type { Replacement } from "./format";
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
          const change = minimalReplacement(before, after);
          if (change) {
            // Obsidian's Editor wraps a CM6 EditorView as .cm (stable,
            // widely relied upon). Needed for coordinate-based anchoring.
            const view = (editor as unknown as { cm?: EditorView }).cm;
            if (view) {
              applyKeepingViewPosition(
                view,
                change,
                editor.posToOffset(editor.getCursor()),
                before,
                after,
              );
            } else {
              // Fallback: minimal replacement without anchoring.
              editor.replaceRange(
                change.insert,
                editor.offsetToPos(change.from),
                editor.offsetToPos(change.to),
              );
            }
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
    setPdfOpensExternally(this.settings.pdfOpenWith === "system");
    setStyledButtons(this.settings.styledButtons);
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.extSet = this.computeExtSet();
    setPdfOpensExternally(this.settings.pdfOpenWith === "system");
    setStyledButtons(this.settings.styledButtons);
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

// Applies the change while keeping what the user is looking at stationary:
// - cursor inside the visible area -> the cursor's content keeps its exact
//   screen position;
// - cursor elsewhere -> the first visible line keeps its screen position.
function applyKeepingViewPosition(
  view: EditorView,
  change: Replacement,
  cursorOffset: number,
  before: string,
  after: string,
): void {
  const rect = view.scrollDOM.getBoundingClientRect();
  const cursorCoords = view.coordsAtPos(Math.min(cursorOffset, view.state.doc.length));
  const cursorInView =
    !!cursorCoords && cursorCoords.top >= rect.top && cursorCoords.bottom <= rect.bottom;

  const anchor = cursorInView
    ? cursorOffset
    : (view.posAtCoords({ x: rect.left + 1, y: rect.top + 1 }) ?? view.viewport.from);
  const anchorCoords = view.coordsAtPos(anchor);
  const yFromTop = anchorCoords ? anchorCoords.top - rect.top : 0;

  // Content-based mapping: exact even inside the changed region, where
  // CodeMirror's positional mapping collapses everything to the region
  // start (which made the view jump to the top of the note).
  const mappedAnchor = mapOffsetByContent(before, after, anchor);
  const mappedCursor = mapOffsetByContent(before, after, cursorOffset);

  // One transaction = one undo step; restore the cursor onto its content.
  view.dispatch({
    changes: { from: change.from, to: change.to, insert: change.insert },
    selection: { anchor: mappedCursor },
  });
  // Scroll so the mapped anchor lands at the same height it had before.
  view.dispatch({
    effects: EditorView.scrollIntoView(mappedAnchor, { y: "start", yMargin: yFromTop }),
  });
}
