export function normalizeTarget(text: string) {
  return text.normalize("NFKC").trim().toLowerCase();
}
export function wikiMatches(text: string) {
  return text.matchAll(
    /(?<![\\[])\[\[([^[\]\n|]{1,200})(?:\|([^[\]\n]{1,200}))?\]\](?!\])/gu,
  );
}
