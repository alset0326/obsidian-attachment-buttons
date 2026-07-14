import { EditorView } from "@codemirror/view";
import { App, TFile } from "obsidian";
import { parseLinkTarget } from "./attachment";
import { openTarget } from "./chip";

const DRAG_THRESHOLD_PX = 5;

let activeDrag = false;

type DragContext = { view: EditorView; raw: string; from: number } | null;

export function makeDraggable(
  chip: HTMLElement,
  view: EditorView,
  app: App,
  raw: string,
  target: string,
  sourcePath: string,
): void {
  // Our own widget replaces exactly the link text, so posAtDOM is exact here.
  wireDrag(chip, app, target, sourcePath, () => ({ view, raw, from: view.posAtDOM(chip) }));
}

// Chips rendered through Obsidian's embed pipeline don't know their editor or
// their exact source range up front — and posAtDOM from inside Obsidian's
// widget is only approximate (it can land after the "!" or inside the
// brackets). Resolve the true range by scanning the document for embeds that
// resolve to this chip's file and taking the one nearest the widget.
// Resolution fails in Reading mode (no editor), which disables drag there;
// the plain click handler still opens the file.
const EMBED_RE = /!\[\[([^\[\]\n]+)\]\]/g;

export function makeEmbedDraggable(
  chip: HTMLElement,
  app: App,
  target: string,
  sourcePath: string,
  file: TFile,
): void {
  wireDrag(chip, app, target, sourcePath, () => {
    // findFromDOM only resolves from the editor's root/content element, not
    // from arbitrary descendants — climb to the root first.
    const editorEl = chip.closest(".cm-editor");
    const view = editorEl ? EditorView.findFromDOM(editorEl as HTMLElement) : null;
    if (!view) return null; // Reading mode
    const approx = view.posAtDOM(chip);
    const text = view.state.doc.toString();

    let best: { from: number; raw: string } | null = null;
    EMBED_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = EMBED_RE.exec(text))) {
      const { linkpath } = parseLinkTarget(m[1]);
      if (app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath) !== file) continue;
      if (!best || Math.abs(m.index - approx) < Math.abs(best.from - approx)) {
        best = { from: m.index, raw: m[0] };
      }
    }
    return best ? { view, raw: best.raw, from: best.from } : null;
  });
}

function wireDrag(
  chip: HTMLElement,
  app: App,
  target: string,
  sourcePath: string,
  resolve: () => DragContext,
): void {
  chip.addEventListener("dragstart", (evt) => evt.preventDefault());

  // The browser fires a click after every pointerup even when pointerdown was
  // preventDefault-ed. When the pointer sequence was handled here (drag-move
  // or click-open via onUp), that trailing click must not open the file
  // again. Only a click with no drag context (Reading mode) opens directly.
  let suppressClick = false;
  chip.addEventListener("click", (evt) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    openTarget(app, target, sourcePath, evt);
  });

  chip.addEventListener("pointerdown", (evt: PointerEvent) => {
    if (evt.button !== 0) return;
    if (activeDrag) return;
    const dragCtx = resolve();
    if (!dragCtx) return; // no editor context (Reading mode): click handles opening
    suppressClick = true;
    const { view, raw, from } = dragCtx;
    activeDrag = true;
    evt.preventDefault();
    evt.stopPropagation();
    chip.setPointerCapture(evt.pointerId);

    const startX = evt.clientX;
    const startY = evt.clientY;
    let dragging = false;
    let ghost: HTMLElement | null = null;
    let caret: HTMLElement | null = null;
    let dropPos: number | null = null;

    const onMove = (ev: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
        dragging = true;
        ghost = chip.cloneNode(true) as HTMLElement;
        ghost.classList.add("attachment-chip-ghost");
        document.body.appendChild(ghost);
        caret = document.createElement("div");
        caret.className = "attachment-drop-caret";
        document.body.appendChild(caret);
        chip.classList.add("attachment-chip-drag-source");
      }
      ghost!.style.left = `${ev.clientX + 8}px`;
      ghost!.style.top = `${ev.clientY + 8}px`;

      dropPos = view.posAtCoords({ x: ev.clientX, y: ev.clientY });
      const rect = dropPos != null ? view.coordsAtPos(dropPos) : null;
      if (rect) {
        caret!.style.display = "";
        caret!.style.left = `${rect.left}px`;
        caret!.style.top = `${rect.top}px`;
        caret!.style.height = `${rect.bottom - rect.top}px`;
      } else {
        caret!.style.display = "none";
      }
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      ghost?.remove();
      caret?.remove();
      chip.classList.remove("attachment-chip-drag-source");
      activeDrag = false;
    };

    const onUp = (ev: PointerEvent) => {
      cleanup();
      if (!dragging) {
        openTarget(app, target, sourcePath, ev);
        return;
      }
      if (dropPos == null) return;
      const to = from + raw.length;
      // Abort if the document shifted under us.
      if (view.state.doc.sliceString(from, to) !== raw) return;
      // Dropping onto (or inside) the original range is a no-op.
      if (dropPos >= from && dropPos <= to) return;
      // Both changes use pre-change coordinates; one dispatch = one undo step.
      view.dispatch({
        changes: [
          { from, to, insert: "" },
          { from: dropPos, insert: raw },
        ],
      });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cleanup);
  });
}
