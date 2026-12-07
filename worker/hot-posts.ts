// Hot posts from search data.
//
// A post is "hot" when people choose it from search results, by one of two
// routes over the last HOT_RULE.windowDays days of data:
//
// - leader: among the HOT_RULE.limit posts with the most Google search clicks,
//   with at least HOT_RULE.minClicks clicks;
// - rising: among the HOT_RULE.rising.limit other posts whose clicks grew the
//   most from the window's first half to its second, with at least
//   HOT_RULE.rising.minClicks clicks in the second half and at least
//   HOT_RULE.rising.minFactor times the first half's.
//
// Evergreen how-tos hold the leader places for months, so without the rising
// route a post people have only just started finding would never show.
// Clicks, not impressions: an impression only means the post was listed, a
// click means someone picked it, which is what the badge's "人気" claims.
//
// The data is the Search Console table esolia-2025's search-console-ingest
// Worker fills nightly (D1 `search-intelligence`, table `search_performance`).
// The blog has been served at esolia.co.jp/blog since 2026-10-24, so its pages
// fall inside the `sc-domain:esolia.co.jp` property that Worker ingests.
//
// The nightly cron in worker/index.ts calls queryHotPosts() and commits the
// result to HOT_POSTS_PATH. The build (scripts/hot.ts, _config.ts) reads that
// file and adds any `hot: true` set by hand in front matter. This module only
// decides which URLs are hot; linking language versions is the build's job,
// because only the build knows which pages share a translation `id`.
//
// The repo is public, so the file holds post paths only, never click counts.

/** Where the cron writes the result, relative to the repo root. */
export const HOT_POSTS_PATH = "data/hot-posts.json";

/** The blog's public origin, as Search Console reports its page URLs. */
export const BLOG_ORIGIN = "https://esolia.co.jp/blog";

export const HOT_RULE = {
  /** How many posts may be hot from search at once. */
  limit: 3,
  /** The number of days of data counted, ending on the latest day stored. */
  windowDays: 28,
  /** Fewer clicks than this in the window never counts as hot. */
  minClicks: 10,
  /**
   * Posts gaining clicks: the window's second half against its first, so with
   * a 28-day window, the last 14 days against the 14 before. Halves of whole
   * weeks, so a weekday pattern cancels out.
   */
  rising: {
    /** How many rising posts may be hot, besides the leaders. */
    limit: 2,
    /** Fewer clicks than this in the second half never counts as rising. */
    minClicks: 10,
    /** The second half needs at least this many times the first half's clicks. */
    minFactor: 2,
  },
  /**
   * Search Console data arrives 2 to 4 days late. Data older than this means
   * the ingest has stopped, and a ranking from it would be stale.
   */
  maxDataAgeDays: 7,
} as const;

/** One row per Search Console page URL, summed over the window. */
export interface PageClicks {
  url: string;
  clicks: number;
  impressions: number;
  /** Clicks in the window's second half; absent means none. */
  recent?: number;
}

/** The hot posts from search, by route. A path is in one list only. */
export interface HotPosts {
  leaders: string[];
  rising: string[];
}

// Minimal D1 types, declared here for the same reason worker/index.ts declares
// its own: no @cloudflare/workers-types alongside the Lume Deno setup.
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

/** Every blog page URL, for LIKE. The blog prefix contains no `%` or `_`. */
const PAGE_PATTERN = `${BLOG_ORIGIN}/%`;

const LATEST_SQL = `SELECT MAX(date) AS latest
FROM search_performance
WHERE page LIKE ?1`;

// Grouped by the raw page URL. Search Console reports a jump link
// (`…/#heading`) as its own page, so fragments are merged in sumByPost(),
// not here. ?4 is the first day of the window's second half.
const WINDOW_SQL =
  `SELECT page AS url, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
  SUM(CASE WHEN date >= ?4 THEN clicks ELSE 0 END) AS recent
FROM search_performance
WHERE page LIKE ?1 AND date BETWEEN ?2 AND ?3
GROUP BY page`;

/**
 * The blog-relative path of a post, as Lume gives it in `page.data.url`
 * (`/posts/<slug>/` or `/en/posts/<slug>/`, not percent-encoded), or null for a
 * URL that is not a post: the blog's home, a category, a tag, an author page.
 * Fragments and query strings are dropped. NFC, like scripts/hot.ts, so a
 * Japanese slug matches however a Mac happened to write its file name.
 */
export function postPath(url: string): string | null {
  if (!url.startsWith(`${BLOG_ORIGIN}/`)) return null;
  const raw = url.slice(BLOG_ORIGIN.length).split(/[#?]/, 1)[0];
  let path: string;
  try {
    path = raw.split("/").map((segment) => decodeURIComponent(segment))
      .join("/").normalize("NFC");
  } catch {
    // Malformed percent-encoding: no post has a URL like that.
    return null;
  }
  return /^\/(?:en\/)?posts\/[^/]+\/$/.test(path) ? path : null;
}

interface PostTotal {
  clicks: number;
  impressions: number;
  recent: number;
}

/** Rows summed per post path, with fragment and non-post rows merged away. */
function sumByPost(rows: readonly PageClicks[]): Map<string, PostTotal> {
  const totals = new Map<string, PostTotal>();
  for (const row of rows) {
    const path = postPath(row.url);
    if (!path) continue;
    const total = totals.get(path) ?? { clicks: 0, impressions: 0, recent: 0 };
    total.clicks += Number(row.clicks) || 0;
    total.impressions += Number(row.impressions) || 0;
    total.recent += Number(row.recent) || 0;
    totals.set(path, total);
  }
  return totals;
}

function byPath(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The paths of the leaders, most clicks first, at most HOT_RULE.limit.
 * Ties go to the post with more impressions, then to the path, so the same
 * data always gives the same answer.
 */
export function rankHotPosts(
  rows: readonly PageClicks[],
  rule: typeof HOT_RULE = HOT_RULE,
): string[] {
  return [...sumByPost(rows)]
    .filter(([, total]) => total.clicks >= rule.minClicks)
    .sort(([pathA, a], [pathB, b]) =>
      b.clicks - a.clicks || b.impressions - a.impressions ||
      byPath(pathA, pathB)
    )
    .slice(0, rule.limit)
    .map(([path]) => path);
}

/**
 * The paths of the rising posts that are not leaders, the biggest gain in
 * clicks first, at most HOT_RULE.rising.limit. A post with no clicks in the
 * first half qualifies on the floor alone, which is how a new post gets in.
 * Ties go to more clicks in the second half, then to the path.
 */
export function rankRisingPosts(
  rows: readonly PageClicks[],
  leaders: readonly string[],
  rule: typeof HOT_RULE = HOT_RULE,
): string[] {
  const { limit, minClicks, minFactor } = rule.rising;
  const exclude = new Set(leaders);
  return [...sumByPost(rows)]
    .map(([path, total]) => ({
      path,
      recent: total.recent,
      gain: total.recent - (total.clicks - total.recent),
      earlier: total.clicks - total.recent,
    }))
    .filter((post) =>
      !exclude.has(post.path) && post.recent >= minClicks &&
      post.recent >= minFactor * post.earlier
    )
    .sort((a, b) =>
      b.gain - a.gain || b.recent - a.recent || byPath(a.path, b.path)
    )
    .slice(0, limit)
    .map((post) => post.path);
}

/** `YYYY-MM-DD` shifted by a number of days. */
function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Read the search data and rank it. Throws when there is no blog data, or
 * when the latest day stored is older than HOT_RULE.maxDataAgeDays: the
 * caller keeps the previous list rather than publish one from stale data.
 */
export async function queryHotPosts(
  db: D1Database,
  now: Date = new Date(),
  rule: typeof HOT_RULE = HOT_RULE,
): Promise<HotPosts> {
  const row = await db.prepare(LATEST_SQL).bind(PAGE_PATTERN).first<
    { latest: string | null }
  >();
  const latest = row?.latest;
  if (!latest || !/^\d{4}-\d{2}-\d{2}$/.test(latest)) {
    throw new Error("search_performance holds no blog pages");
  }
  const today = now.toISOString().slice(0, 10);
  if (latest < shiftDate(today, -rule.maxDataAgeDays)) {
    throw new Error(
      `search data ends ${latest}, more than ${rule.maxDataAgeDays} days ago; is the search-console-ingest Worker running?`,
    );
  }
  const start = shiftDate(latest, -(rule.windowDays - 1));
  const secondHalf = shiftDate(latest, -(Math.floor(rule.windowDays / 2) - 1));
  const { results } = await db.prepare(WINDOW_SQL)
    .bind(PAGE_PATTERN, start, latest, secondHalf)
    .all<PageClicks>();
  const leaders = rankHotPosts(results, rule);
  return { leaders, rising: rankRisingPosts(results, leaders, rule) };
}

/** The rule in words, recorded in the file so a reader knows what it means. */
export function describeRule(rule: typeof HOT_RULE = HOT_RULE): string {
  const half = Math.floor(rule.windowDays / 2);
  return `Up to ${rule.limit} posts with the most Google search clicks over the last ${rule.windowDays} days of data, at least ${rule.minClicks} clicks each; and up to ${rule.rising.limit} others whose clicks grew most, with at least ${rule.rising.minClicks} clicks in the last ${half} days and at least ${rule.rising.minFactor} times the ${half} days before.`;
}

/**
 * The file the cron commits. `posts` is every hot post, the list the build
 * reads; `rising` says which of them came in as rising. Paths are sorted, so
 * the file changes only when a set changes, not when two posts swap places.
 */
export function renderHotPostsFile(
  hot: HotPosts,
  rule: typeof HOT_RULE = HOT_RULE,
): string {
  const doc = {
    $comment:
      "Written by the blog Worker's nightly cron from Search Console data (worker/hot-posts.ts). Do not edit: to mark a post hot by hand, set `hot: true` in its front matter.",
    rule: describeRule(rule),
    posts: [...hot.leaders, ...hot.rising].sort(byPath),
    rising: [...hot.rising].sort(byPath),
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}
