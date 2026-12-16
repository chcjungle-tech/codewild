import { parse, parseFragment, serialize } from "parse5";

// Render only screen assignments. This does not execute server code, grade a
// repair, or substitute expected output for the player's actual source.
export function foundationScreenPreview(files) {
  let task;
  try { task = JSON.parse(files?.["public/assignment.json"]); } catch { return null; }
  if (!["html", "css"].includes(task?.kind)) return null;
  const path = task.kind === "css" ? "public/css-preview.html" : task.file;
  if (typeof path !== "string" || !/^public\/[\w./-]+\.html$/.test(path) || path.split("/").includes("..") || typeof files[path] !== "string") return null;
  const document = parse(files[path]);
  const attributes = node => Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]));
  function clean(parent) {
    parent.childNodes = (parent.childNodes || []).flatMap(node => {
      const attrs = attributes(node);
      if (["script", "base", "iframe", "object", "embed"].includes(node.tagName) || (node.tagName === "meta" && attrs["http-equiv"])) return [];
      if (node.tagName === "link") {
        if (!attrs.rel?.toLowerCase().split(/\s+/).includes("stylesheet") || !attrs.href) return [];
        let asset;
        try {
          const url = new URL(attrs.href, `https://screen.invalid/${path.slice(7)}`);
          if (url.origin !== "https://screen.invalid") return [];
          asset = files[`public${decodeURIComponent(url.pathname)}`];
        } catch { return []; }
        if (typeof asset !== "string") return [];
        // CSS is inserted as text, never as HTML or an executable script.
        return parseFragment(`<style>${asset.replace(/</g, "\\3c ")}</style>`).childNodes;
      }
      if (node.attrs) node.attrs = node.attrs.filter(attr => !/^on/i.test(attr.name) && !["href", "action", "formaction", "target"].includes(attr.name));
      if (node.childNodes) clean(node);
      if (node.content) clean(node.content);
      return [node];
    });
  }
  clean(document);
  const head = document.childNodes.find(node => node.tagName === "html")?.childNodes.find(node => node.tagName === "head");
  if (!head) return null;
  const policy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
  const trusted = parseFragment(`<meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1">`).childNodes;
  head.childNodes.unshift(...trusted);
  return serialize(document);
}
