# Attachment Buttons

An [Obsidian](https://obsidian.md) plugin that renders every link or embed to a
non-markdown attachment as one uniform, native-looking **file button** — click
to open, drag to move the link, right-click for the full link menu. Comes with
a "Format note" command that normalizes blank lines and puts each attachment
on its own line.

## What

In a note, both forms of attachment references

```markdown
[[report.pdf]]   [[slides.pptx]]   [[archive.zip]]
![[report.pdf]]  ![[demo.mp4]]     ![[song.mp3]]
```

render as the same button (icon + filename), styled exactly like Obsidian's
own generic file embed, in **Live Preview and Reading mode**:

- **Click** — open the file (Cmd/Ctrl-click: new tab)
- **Drag** (Live Preview) — press and move ≥ 5 px to pick the button up, drop
  it anywhere in the note; the `[[...]]` text moves there as a single undo step
- **Right-click** — the exact native link context menu (Open in new tab /
  Open to the right / Rename, plus items added by other plugins)
- **Cursor on the line** — the raw `[[...]]` source is revealed for editing,
  with the button kept visible below the line (the same motion native embeds
  have); move the cursor away and it collapses back to the button

Not touched: images (`![[photo.png]]` still renders inline), links and
transclusions of notes (`[[Other Note]]`, `![[Other Note]]`), canvas files,
and anything inside code blocks or inline code.

## Why

Out of the box, Obsidian renders attachment references inconsistently:

- `[[file.pdf]]` is a plain text hyperlink
- `![[file.pdf]]` is a full inline PDF viewer
- `![[file.docx]]` is a file button
- `![[song.mp3]]` is an audio player

Dragging any of them opens the file instead of letting you reposition the
link, and right-clicking a rendered embed shows the generic editor menu
instead of the link menu (no Rename). This plugin makes them all behave the
same: one button, one set of interactions, and drag means *move*, not *open*.

## How it works

- **Links** (`[[...]]`): a CodeMirror 6 extension replaces the link text with
  a button widget. A link that occupies a whole line renders as a block
  widget (same geometry as native embeds); a link inside a sentence renders
  inline.
- **Embeds** (`![[...]]`): the plugin registers its own renderers in
  Obsidian's embed registry, so Obsidian's native embed pipeline (block
  layout, source reveal while editing, Reading-mode rendering) draws the
  button as the embed content. This is also what prevents the PDF viewer and
  audio/video players from being created — while the plugin is enabled, those
  renderers are swapped out, and they are restored the moment it unloads.
- **Looks**: the button reuses Obsidian's own `.file-embed` classes as its
  base, so it matches the native docx-style button and follows any theme. On
  top of that base, an optional styled look (the **Styled buttons** setting,
  on by default): the per-type icon sits at the left edge, the file name is
  centered, and an uppercase extension pill sits at the right edge — icon
  and pill tinted with the same category color (PDF, document, presentation,
  spreadsheet, archive, audio, video) — plus a hover highlight. All colors
  come from theme variables.
- **Drag**: pointer-based with a 5 px threshold — a ghost button follows the
  cursor, an insertion caret marks the drop point, and the move is one editor
  transaction (one undo step). Dropping onto itself or outside the editor is
  a no-op. Drag is Live-Preview-only; in Reading mode buttons click-to-open.
- **Menu**: right-click calls the same internal handler Obsidian's editor
  uses for link context menus, so the menu is identical, including entries
  contributed by other plugins.

Note: the embed registry and the link-menu handler are undocumented Obsidian
internals. The plugin fails soft if they change — buttons keep working, only
the affected integration degrades — but a future Obsidian update could
require an adjustment here.

## Commands

**Format note: normalize blank lines** (command palette) tidies the active
note in one undo step:

1. Different field types — headings, content, attachment lines, code fences,
   frontmatter — are separated by exactly one blank line: added when missing,
   collapsed when there are several.
2. A line mixing attachments with anything else is fully separated: every
   attachment (of an enabled type) moves to its own line, separated from
   every neighbor — text or another attachment — by one blank line.

What never triggers a split: links of non-enabled types (images, notes,
unlisted extensions), tokens inside inline code or `%% comments %%`, and
escaped links (`\[[...]]`). What is never split apart: headings, list items,
quotes, table rows, and indented code blocks. Code fence, frontmatter, and
multi-line `%% comment %%` contents are untouched, and a trailing block ID
(`[[a.pdf]] ^ref`) stays with its attachment so references don't break.
Formatting never changes the note's non-whitespace content — a
property-tested guarantee.

Your view stays put: if the cursor is in the visible area, its line keeps
its exact screen position (and the cursor stays on the same character);
otherwise the first visible line is anchored. Attachment detection follows
the settings below. The command can be toggled off in settings, and you can
assign it a shortcut under **Settings → Hotkeys** (search for "Format
note").

## Settings

**Settings → Attachment Buttons** has five options:

- **PDF buttons** (toggle, on by default) — PDF gets its own switch because it
  needs special handling: enabling it swaps out Obsidian's inline PDF preview
  renderer; disabling restores stock previews.
- **Open PDF with** (dropdown: Obsidian / System default app) — what clicking
  a PDF button opens: Obsidian's PDF viewer tab, or your OS's default PDF
  reader. Unresolved links always fall back to Obsidian's handling.
- **File types** — the list of other extensions that render as buttons
  (comma- or space-separated), prefilled with defaults: documents
  (`doc docx ppt pptx xls xlsx csv`), archives (`zip 7z rar tar gz`), audio
  (`mp3 wav m4a flac ogg`), and video (`mp4 webm mov mkv`). A reset button
  restores the defaults. Extensions not listed keep stock Obsidian behavior.
  Markdown, canvas, and image files are always excluded, even if listed.
- **Styled buttons** (toggle, on by default) — the styled look described
  above: colored per-type icon on the left, centered file name, extension
  tag at the right edge. Turn off for the plain native button look.
- **Format note command** (toggle, on by default) — enables the format
  command; off hides it from the palette and disables its hotkey.

Every settings change rebuilds open markdown views, so it applies
immediately — no reload needed.

## Installing

Not (yet) in the community plugin store. Manual install:

1. Build (see Development below) — this produces an `attachment-buttons/`
   folder containing `main.js`, `manifest.json`, and `styles.css`.
2. Copy that folder into your vault:

   ```bash
   cp -r attachment-buttons "<your-vault>/.obsidian/plugins/"
   ```

3. In Obsidian: **Settings → Community plugins** → turn off Restricted mode
   (if on) → enable **Attachment Buttons**.

Disabling the plugin restores stock Obsidian behavior completely, including
PDF previews and media players.

## Development

```bash
npm install        # legacy-peer-deps is preconfigured in .npmrc
npm test           # vitest unit tests (pure logic + DOM, no Obsidian needed)
npm run build      # typecheck + bundle into ./attachment-buttons/
npm run dev        # watch mode
npm version patch  # bump manifest.json + versions.json for a release
```

The build writes the distributable `attachment-buttons/` folder at the repo
root; it does not touch any vault. To test in Obsidian, copy it into
`test-vault/` — a ready-made vault with sample attachments and a `Test Note`
covering the interesting cases (both link forms, alias, image/note negatives,
code blocks, an unresolved target):

```bash
cp -r attachment-buttons test-vault/.obsidian/plugins/
```

Open the vault in Obsidian, enable the plugin once, and use "Reload app
without saving" after each rebuild + copy.

Source layout:

| File | Responsibility |
|---|---|
| `src/main.ts` | plugin entry: registers everything |
| `src/attachment.ts` | what counts as an attachment (pure logic) |
| `src/settings.ts` | settings tab + extension-list parsing |
| `src/chip.ts` | button DOM + open / context-menu actions |
| `src/format.ts` | the "Format note" blank-line normalizer (pure logic) |
| `src/livePreview.ts` | link rendering in the editor (block + inline widgets) |
| `src/nativeEmbeds.ts` | embed registry takeover (embeds render our button) |
| `src/drag.ts` | pointer drag: move link text, click-to-open |
| `src/readingMode.ts` | Reading-mode link post-processor |

## Limitations

- Drag works within one note; no cross-note drag.
- Embeds of extensions not in the File types list fall back to Obsidian's
  stock rendering (generic file box for unknown types).
- Desktop-focused; on mobile, buttons open on tap but drag is untested.
