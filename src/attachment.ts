export const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "avif", "bmp"]);

export interface LinkTarget {
  linkpath: string;
  ext: string | null;
  name: string;
}

export function parseLinkTarget(raw: string): LinkTarget {
  const noAlias = raw.split("|")[0];
  const linkpath = noAlias.split("#")[0].trim();
  const name = linkpath.substring(linkpath.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : null;
  return { linkpath, ext, name };
}

// A target renders as a button when its extension is in the user-enabled
// set. Markdown and images are always excluded, whatever the set contains.
export function isAttachment(raw: string, enabled: ReadonlySet<string>): boolean {
  const { ext } = parseLinkTarget(raw);
  return ext !== null && ext !== "md" && !IMAGE_EXTS.has(ext) && enabled.has(ext);
}
