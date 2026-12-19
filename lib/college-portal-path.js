import { validCollegeAddress } from "./college-routing.js";

// The address selects a college; signed sessions still authorize every request.
export function collegePortalTarget(path) {
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[\\\r\n]/.test(path)
  )
    return false;
  const pathname = path.split(/[?#]/, 1)[0];
  try {
    if (
      pathname.split("/").some((part) => {
        const decoded = decodeURIComponent(part);
        return decoded === "." || decoded === ".." || /[\\/]/.test(decoded);
      })
    )
      return false;
  } catch {
    return false;
  }
  return (
    pathname === "/" ||
    /^\/(?:gamer|commander|centre-command|discussion)(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(
      pathname,
    ) ||
    /^\/(?:recover|college|code-studio)\/?$/.test(pathname) ||
    pathname === "/bub-v2/day1" ||
    /^\/api\/(?!platform(?:\/|$)|cc-workspace(?:\/|$)|internal(?:\/|$))[a-zA-Z0-9_:%.-]+(?:\/[a-zA-Z0-9_:%.-]+)*\/?$/.test(
      pathname,
    )
  );
}
export function parseCollegePortalPath(path) {
  if (typeof path !== "string") return null;
  const match = path.match(/^\/c\/([^/?#]+)(\/[^?#]*)?(?:[?#].*)?$/);
  if (!match || !validCollegeAddress(match[1])) return null;
  const target = match[2] || "/";
  if (!collegePortalTarget(target)) return null;
  return {
    slug: match[1],
    target: target === "/" ? "/gamer/dashboard" : target,
    entry: target === "/",
  };
}
export function collegePortalHref(href, portal) {
  if (!portal?.pathBased || !validCollegeAddress(portal.slug)) return href;
  if (href && typeof href === "object") {
    if (href.host || href.hostname || href.protocol) return href;
    return typeof href.pathname === "string"
      ? { ...href, pathname: collegePortalHref(href.pathname, portal) }
      : href;
  }
  if (!collegePortalTarget(href)) return href;
  return `/c/${portal.slug}${href.startsWith("/?") || href.startsWith("/#") ? href.slice(1) : href === "/" ? "" : href}`;
}
