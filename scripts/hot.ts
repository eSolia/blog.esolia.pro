// Which posts show the "hot" badge.
//
// Two sources, either one enough:
//
//   1. Search data. data/hot-posts.json lists the paths of the posts that
//      are hot from Search Console clicks. The blog Worker's nightly cron
//      writes it (worker/hot-posts.ts); nobody edits it by hand.
//   2. Front matter. `hot: true`, set in the CMS to draw attention to a post
//      whatever its traffic.
//
// Hotness belongs to the article, not to one language version: if the
// Japanese or the English version is hot, both show the badge. Versions of
// one article share their front matter `id` (the same key the multilanguage
// plugin links them by); a post without an `id` stands alone.

/** The fields of a post's data this needs. */
export interface HotCandidate {
  url?: unknown;
  id?: unknown;
  hot?: unknown;
  oldUrl?: unknown;
}

/** The key all language versions of one article share. */
export function articleKey(data: HotCandidate): string | null {
  if (typeof data.id === "string" && data.id.trim()) return `id:${data.id}`;
  if (typeof data.url === "string" && data.url) return `url:${data.url}`;
  return null;
}

/** The post paths in the file, after checking its shape. */
export function parseHotPostsFile(text: string): string[] {
  const doc = JSON.parse(text) as { posts?: unknown };
  if (
    !Array.isArray(doc?.posts) ||
    !doc.posts.every((path) => typeof path === "string")
  ) {
    throw new Error("data/hot-posts.json: `posts` must be a list of paths");
  }
  return doc.posts;
}

/**
 * The keys of the hot articles, and the search paths that matched no post
 * (a post renamed or deleted since the cron last ran; the build warns).
 * A path matches a post's current `url` or any of its `oldUrl`s, compared in
 * NFC so a decomposed Japanese file name cannot hide a match.
 */
export function hotArticleKeys(
  posts: readonly HotCandidate[],
  searchPaths: readonly string[],
): { keys: Set<string>; unmatched: string[] } {
  const byUrl = new Map<string, string>();
  for (const data of posts) {
    const key = articleKey(data);
    if (!key) continue;
    const urls = [data.url, ...(Array.isArray(data.oldUrl) ? data.oldUrl : [])];
    for (const url of urls) {
      if (typeof url === "string" && url) byUrl.set(url.normalize("NFC"), key);
    }
  }

  const keys = new Set<string>();
  const unmatched: string[] = [];
  for (const path of searchPaths) {
    const key = byUrl.get(path.normalize("NFC"));
    if (key) keys.add(key);
    else unmatched.push(path);
  }
  for (const data of posts) {
    const key = articleKey(data);
    if (key && data.hot === true) keys.add(key);
  }
  return { keys, unmatched };
}
