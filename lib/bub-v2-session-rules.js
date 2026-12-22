// Shared by the preparation form and server; never use the display label as an ID.
export const v2SessionNameKey = value => typeof value === "string"
  ? value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase() : "";

export function nextV2SessionName(names = []) {
  const taken = new Set(names.map(v2SessionNameKey));
  if (!taken.has(v2SessionNameKey("VOW Day 1"))) return "VOW Day 1";
  for (let number = 2; ; number++) {
    const name = `VOW Day 1 (${number})`;
    if (!taken.has(v2SessionNameKey(name))) return name;
  }
}
