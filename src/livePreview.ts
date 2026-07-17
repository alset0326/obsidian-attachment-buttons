import { syntaxTree } from "@codemirror/language";
import { EditorState, Extension, Prec, RangeSetBuilder, StateField } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { App, editorInfoField, editorLivePreviewField } from "obsidian";
import { isAttachment, parseLinkTarget } from "./attachment";
import { createChip, openTarget, wireContextMenu } from "./chip";
import { makeDraggable } from "./drag";

const LINK_RE = /!?\[\[([^\[\]\n]+)\]\]/g;

class ChipWidget extends WidgetType {
  constructor(
    readonly app: App,
    readonly raw: string, // full source text, e.g. "[[a.pdf|x]]"
    readonly target: string, // inner text between the brackets
    readonly sourcePath: string,
    readonly draggable: boolean,
  ) {
    super();
  }

  eq(other: ChipWidget): boolean {
    return (
      other.raw === this.raw &&
      other.sourcePath === this.sourcePath &&
      other.draggable === this.draggable
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const { linkpath, name, ext } = parseLinkTarget(this.target);
    const resolved = !!this.app.metadataCache.getFirstLinkpathDest(linkpath, this.sourcePath);
    const chip = createChip(name, resolved, ext);
    wireContextMenu(chip, this.app, this.target, this.sourcePath);
    if (this.draggable) {
      makeDraggable(chip, view, this.app, this.raw, this.target, this.sourcePath);
    } else {
      chip.addEventListener("click", (evt) =>
        openTarget(this.app, this.target, this.sourcePath, evt),
      );
    }
    return chip;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

// True when the syntax tree tokenized this match as an internal link — this
// naturally skips code blocks, inline code, and frontmatter.
function isLinkToken(state: EditorState, start: number, matchText: string): boolean {
  const innerStart = start + matchText.indexOf("[[") + 2;
  return syntaxTree(state).resolveInner(innerStart, 1).name.includes("internal-link");
}

function selectionTouches(state: EditorState, start: number, end: number): boolean {
  return state.selection.ranges.some((r) => r.from <= end && r.to >= start);
}

// Links that occupy a whole line render exactly like embeds: a block widget
// replacing the line, and — while the selection touches the link — the raw
// source with the chip as a block widget below it. Block decorations must be
// provided by a StateField, not a ViewPlugin.
function buildBlockDecorations(
  state: EditorState,
  app: App,
  exts: ReadonlySet<string>,
): DecorationSet {
  if (!state.field(editorLivePreviewField)) return Decoration.none;

  const sourcePath = state.field(editorInfoField).file?.path ?? "";
  const builder = new RangeSetBuilder<Decoration>();
  const text = state.doc.toString();

  LINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LINK_RE.exec(text))) {
    // Embeds are rendered by Obsidian's own pipeline (see nativeEmbeds.ts).
    if (m[0].startsWith("!")) continue;
    if (!isAttachment(m[1], exts)) continue;
    const start = m.index;
    const end = start + m[0].length;
    const line = state.doc.lineAt(start);
    // Only links that are exactly the whole line render as blocks; links
    // inside surrounding text stay inline (handled by the ViewPlugin below).
    if (line.text !== m[0]) continue;
    if (!isLinkToken(state, start, m[0])) continue;

    if (selectionTouches(state, start, end)) {
      // Source revealed: keep the chip visible as a block below the line.
      builder.add(
        line.to,
        line.to,
        Decoration.widget({
          widget: new ChipWidget(app, m[0], m[1], sourcePath, false),
          block: true,
          side: 1,
        }),
      );
    } else {
      builder.add(
        start,
        end,
        Decoration.replace({
          widget: new ChipWidget(app, m[0], m[1], sourcePath, true),
          block: true,
        }),
      );
    }
  }
  return builder.finish();
}

function linkBlockField(app: App, getExts: () => ReadonlySet<string>): Extension {
  return StateField.define<DecorationSet>({
    create: (state) => buildBlockDecorations(state, app, getExts()),
    update: (deco, tr) =>
      tr.docChanged || tr.selection || tr.reconfigured
        ? buildBlockDecorations(tr.state, app, getExts())
        : deco,
    provide: (field) => EditorView.decorations.from(field),
  });
}

// Inline chips for links that share their line with other text. Selection
// touching the range reveals the raw source (no extra widget — same as
// native inline links, which don't change the line's height meaningfully).
function buildInlineDecorations(
  view: EditorView,
  app: App,
  exts: ReadonlySet<string>,
): DecorationSet {
  if (!view.state.field(editorLivePreviewField)) return Decoration.none;

  const sourcePath = view.state.field(editorInfoField).file?.path ?? "";
  const builder = new RangeSetBuilder<Decoration>();

  for (const { from, to } of view.visibleRanges) {
    const text = view.state.doc.sliceString(from, to);
    LINK_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = LINK_RE.exec(text))) {
      if (m[0].startsWith("!")) continue;
      if (!isAttachment(m[1], exts)) continue;
      const start = from + m.index;
      const end = start + m[0].length;
      const line = view.state.doc.lineAt(start);
      if (line.text === m[0]) continue; // whole-line links are blocks (above)
      if (!isLinkToken(view.state, start, m[0])) continue;
      if (selectionTouches(view.state, start, end)) continue;
      builder.add(
        start,
        end,
        Decoration.replace({ widget: new ChipWidget(app, m[0], m[1], sourcePath, true) }),
      );
    }
  }
  return builder.finish();
}

export function livePreviewExtension(app: App, getExts: () => ReadonlySet<string>): Extension {
  return [
    linkBlockField(app, getExts),
    // Prec.highest so our inline replacements win over Obsidian's own
    // decorations on the same ranges.
    Prec.highest(
      ViewPlugin.fromClass(
        class {
          decorations: DecorationSet;

          constructor(view: EditorView) {
            this.decorations = buildInlineDecorations(view, app, getExts());
          }

          update(update: ViewUpdate) {
            if (
              update.docChanged ||
              update.viewportChanged ||
              update.selectionSet ||
              update.startState.field(editorLivePreviewField) !==
                update.state.field(editorLivePreviewField) ||
              update.transactions.some((tr) => tr.reconfigured)
            ) {
              this.decorations = buildInlineDecorations(update.view, app, getExts());
            }
          }
        },
        { decorations: (v) => v.decorations },
      ),
    ),
  ];
}
