import { PluginSettingTab, Setting } from "obsidian";
import type { App } from "obsidian";
import { IMAGE_EXTS } from "./attachment";
import type AttachmentButtonsPlugin from "./main";

// Types the File types list must never contain: pdf has its own toggle,
// markdown/canvas/images are never rendered as buttons. Filtering them out
// at every entry point keeps them from reaching the renderers or the embed
// registry through stale or hand-edited settings.
const EXCLUDED_EXTS = new Set(["pdf", "md", "canvas", ...IMAGE_EXTS]);

export function sanitizeExtensions(exts: string[]): string[] {
  return exts.filter((e) => !EXCLUDED_EXTS.has(e));
}

// PDF is controlled by its own toggle, not this list.
// prettier-ignore
export const DEFAULT_EXTENSIONS = [
  // documents
  "doc", "docx", "ppt", "pptx", "xls", "xlsx", "csv",
  // archives
  "zip", "7z", "rar", "tar", "gz",
  // audio
  "mp3", "wav", "m4a", "flac", "ogg",
  // video
  "mp4", "webm", "mov", "mkv",
];

export type PdfOpenWith = "obsidian" | "system";

export interface AttachmentButtonsSettings {
  extensions: string[];
  pdfButtons: boolean;
  pdfOpenWith: PdfOpenWith;
  formatCommand: boolean;
  styledButtons: boolean;
}

export const DEFAULT_SETTINGS: AttachmentButtonsSettings = {
  extensions: [...DEFAULT_EXTENSIONS],
  pdfButtons: true,
  pdfOpenWith: "obsidian",
  formatCommand: true,
  styledButtons: true,
};

// ".DocX zip, pdf" -> ["docx", "zip"] (lowercased, deduped, dots and junk
// stripped, unsupported types removed).
export function parseExtensions(input: string): string[] {
  return sanitizeExtensions([
    ...new Set(
      input
        .toLowerCase()
        .split(/[,\s.]+/)
        .map((s) => s.trim())
        .filter((s) => /^[a-z0-9]+$/.test(s)),
    ),
  ]);
}

export class AttachmentButtonsSettingTab extends PluginSettingTab {
  // Unsaved File types text, or null when the field matches the settings.
  // Saving applies the embed takeover and rebuilds open views — far too
  // heavy per keystroke, so edits are held here and committed once, when
  // the field loses focus or the tab is closed.
  private pendingExtensions: string | null = null;

  constructor(
    app: App,
    readonly plugin: AttachmentButtonsPlugin,
  ) {
    super(app, plugin);
  }

  private async commitExtensions(): Promise<void> {
    if (this.pendingExtensions === null) return;
    this.plugin.settings.extensions = parseExtensions(this.pendingExtensions);
    this.pendingExtensions = null;
    await this.plugin.saveSettings();
  }

  hide(): void {
    void this.commitExtensions();
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("PDF buttons")
      .setDesc(
        "Render PDF links and embeds as attachment buttons and disable the " +
          "inline PDF preview. Toggling rebuilds open notes so the change " +
          "applies immediately.",
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.pdfButtons).onChange(async (value) => {
          this.plugin.settings.pdfButtons = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Open PDF with")
      .setDesc(
        "What clicking a PDF button opens: Obsidian's PDF viewer, or your " +
          "system's default PDF reader.",
      )
      .addDropdown((drop) =>
        drop
          .addOption("obsidian", "Obsidian")
          .addOption("system", "System default app")
          .setValue(this.plugin.settings.pdfOpenWith)
          .onChange(async (value) => {
            this.plugin.settings.pdfOpenWith = value === "system" ? "system" : "obsidian";
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("File types")
      .setDesc(
        "Extensions that render as attachment buttons, separated by commas or " +
          "spaces. Files with other extensions keep Obsidian's default " +
          "behavior. Markdown, canvas, and image files are always excluded; " +
          "PDF is controlled by the toggle above.",
      )
      .addTextArea((text) => {
        text.inputEl.rows = 6;
        text.inputEl.cols = 40;
        // Blur fires when focus moves to any other option in the tab.
        text.inputEl.addEventListener("blur", () => void this.commitExtensions());
        return text
          .setValue(this.plugin.settings.extensions.join(", "))
          .onChange((value) => {
            this.pendingExtensions = value;
          });
      })
      .addExtraButton((btn) =>
        btn
          .setIcon("rotate-ccw")
          .setTooltip("Restore defaults")
          .onClick(async () => {
            this.pendingExtensions = null;
            this.plugin.settings.extensions = [...DEFAULT_EXTENSIONS];
            await this.plugin.saveSettings();
            this.display();
          }),
      );

    new Setting(containerEl)
      .setName("Styled buttons")
      .setDesc(
        "Colored per-type icon on the left, centered file name, and an " +
          "uppercase extension tag at the right edge of every button. Turn " +
          "off for the plain native button look.",
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.styledButtons).onChange(async (value) => {
          this.plugin.settings.styledButtons = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Format note command")
      .setDesc(
        "Enable the \"Format note: normalize blank lines\" command. Assign it " +
          "a shortcut under Settings → Hotkeys. Turning this off hides the " +
          "command and disables its hotkey.",
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.formatCommand).onChange(async (value) => {
          this.plugin.settings.formatCommand = value;
          await this.plugin.saveSettings();
        }),
      );
  }
}
