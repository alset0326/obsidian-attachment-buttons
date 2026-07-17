import { App, MarkdownPostProcessor } from "obsidian";
import { isAttachment, parseLinkTarget } from "./attachment";
import { createChip, openTarget, wireContextMenu } from "./chip";

export function buildPostProcessor(
  app: App,
  getExts: () => ReadonlySet<string>,
): MarkdownPostProcessor {
  return (el, ctx) => {
    const found: { old: Element; target: string }[] = [];

    el.querySelectorAll("a.internal-link").forEach((a) => {
      const target = a.getAttribute("data-href") ?? a.getAttribute("href") ?? "";
      if (isAttachment(target, getExts())) found.push({ old: a, target });
    });

    el.querySelectorAll("span.internal-embed").forEach((s) => {
      const target = s.getAttribute("src") ?? "";
      if (isAttachment(target, getExts())) found.push({ old: s, target });
    });

    for (const { old, target } of found) {
      const { linkpath, name, ext } = parseLinkTarget(target);
      const resolved = !!app.metadataCache.getFirstLinkpathDest(linkpath, ctx.sourcePath);
      const chip = createChip(name, resolved, ext);
      chip.addEventListener("click", (evt) => openTarget(app, target, ctx.sourcePath, evt));
      wireContextMenu(chip, app, target, ctx.sourcePath);
      old.replaceWith(chip);
    }
  };
}
