import { assertEquals, assertRejects, assertThrows } from "jsr:@std/assert@1";
import {
  type D1Database,
  HOT_RULE,
  postPath,
  queryHotPosts,
  rankHotPosts,
  renderHotPostsFile,
} from "../worker/hot-posts.ts";
import {
  articleKey,
  hotArticleKeys,
  parseHotPostsFile,
} from "../scripts/hot.ts";

const FREEZE_JA =
  "https://esolia.co.jp/blog/posts/20250412-%E3%83%91%E3%82%BD%E3%82%B3%E3%83%B3%E3%81%8C%E3%83%95%E3%83%AA%E3%83%BC%E3%82%BA%E3%81%97%E3%81%9F-ja/";

// --- worker/hot-posts.ts ----------------------------------------------------

Deno.test("postPath decodes a post URL to its Lume path", () => {
  assertEquals(
    postPath(FREEZE_JA),
    "/posts/20250412-パソコンがフリーズした-ja/",
  );
  assertEquals(
    postPath(
      "https://esolia.co.jp/blog/en/posts/20260623-what-is-a-server-en/",
    ),
    "/en/posts/20260623-what-is-a-server-en/",
  );
});

Deno.test("postPath drops jump-link fragments and query strings", () => {
  assertEquals(
    postPath(`${FREEZE_JA}#%E5%B0%91%E3%81%97`),
    "/posts/20250412-パソコンがフリーズした-ja/",
  );
  assertEquals(
    postPath("https://esolia.co.jp/blog/posts/a-ja/?utm_source=x"),
    "/posts/a-ja/",
  );
});

Deno.test("postPath composes a decomposed slug (NFC)", () => {
  // パ written as ハ + combining handakuten, as macOS file names can be.
  const decomposed = encodeURIComponent("パ");
  assertEquals(
    postPath(`https://esolia.co.jp/blog/posts/${decomposed}-ja/`),
    "/posts/パ-ja/",
  );
});

Deno.test("postPath rejects pages that are not posts", () => {
  for (
    const url of [
      "https://esolia.co.jp/blog/",
      "https://esolia.co.jp/blog/en/",
      "https://esolia.co.jp/blog/category/Security/",
      "https://esolia.co.jp/blog/en/tags/PHP/",
      "https://esolia.co.jp/blog/posts/",
      "https://esolia.co.jp/blog/posts/a-ja/extra/",
      "https://esolia.co.jp/en/services/",
      "https://blog.esolia.pro/posts/a-ja/",
      "https://esolia.co.jp/blogposts/a-ja/",
      "https://esolia.co.jp/blog/posts/%E3%83-ja/", // malformed encoding
    ]
  ) {
    assertEquals(postPath(url), null, url);
  }
});

Deno.test("rankHotPosts adds a post's fragment rows to its total", () => {
  const rows = [
    {
      url: "https://esolia.co.jp/blog/posts/a-ja/",
      clicks: 6,
      impressions: 10,
    },
    {
      url: "https://esolia.co.jp/blog/posts/a-ja/#h",
      clicks: 5,
      impressions: 10,
    },
    {
      url: "https://esolia.co.jp/blog/posts/b-ja/",
      clicks: 9,
      impressions: 99,
    },
  ];
  // a: 11 clicks clears the floor of 10; b: 9 does not.
  assertEquals(rankHotPosts(rows), ["/posts/a-ja/"]);
});

Deno.test("rankHotPosts keeps the top posts, most clicks first", () => {
  const rows = ["a", "b", "c", "d", "e"].map((slug, i) => ({
    url: `https://esolia.co.jp/blog/posts/${slug}-ja/`,
    clicks: 10 + i * 5,
    impressions: 100,
  }));
  assertEquals(rankHotPosts(rows), [
    "/posts/e-ja/",
    "/posts/d-ja/",
    "/posts/c-ja/",
  ]);
  assertEquals(rankHotPosts(rows).length, HOT_RULE.limit);
});

Deno.test("rankHotPosts breaks ties by impressions, then path", () => {
  const rows = [
    {
      url: "https://esolia.co.jp/blog/posts/c-ja/",
      clicks: 20,
      impressions: 5,
    },
    {
      url: "https://esolia.co.jp/blog/posts/b-ja/",
      clicks: 20,
      impressions: 9,
    },
    {
      url: "https://esolia.co.jp/blog/posts/a-ja/",
      clicks: 20,
      impressions: 5,
    },
  ];
  assertEquals(rankHotPosts(rows), [
    "/posts/b-ja/",
    "/posts/a-ja/",
    "/posts/c-ja/",
  ]);
});

Deno.test("rankHotPosts returns nothing when no post reaches the floor", () => {
  const rows = [
    {
      url: "https://esolia.co.jp/blog/posts/a-ja/",
      clicks: 9,
      impressions: 900,
    },
  ];
  assertEquals(rankHotPosts(rows), []);
});

/** A stand-in for D1 that records what it was asked. */
function fakeDb(latest: string | null, rows: unknown[]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db: D1Database = {
    prepare(sql: string) {
      const call = { sql, params: [] as unknown[] };
      calls.push(call);
      const stmt = {
        bind(...values: unknown[]) {
          call.params = values;
          return stmt;
        },
        all<T>() {
          return Promise.resolve({ results: rows as T[] });
        },
        first<T>() {
          return Promise.resolve({ latest } as T);
        },
      };
      return stmt;
    },
  };
  return { db, calls };
}

Deno.test("queryHotPosts counts the 28 days ending on the latest data", async () => {
  const { db, calls } = fakeDb("2026-12-03", [
    { url: FREEZE_JA, clicks: 182, impressions: 44436 },
  ]);
  const hot = await queryHotPosts(db, new Date("2026-12-07T17:00:00Z"));
  assertEquals(hot, ["/posts/20250412-パソコンがフリーズした-ja/"]);
  assertEquals(calls[1].params, [
    "https://esolia.co.jp/blog/%",
    "2026-11-06",
    "2026-12-03",
  ]);
});

Deno.test("queryHotPosts refuses stale data rather than rank it", async () => {
  const { db } = fakeDb("2026-11-20", []);
  await assertRejects(
    () => queryHotPosts(db, new Date("2026-12-07T17:00:00Z")),
    Error,
    "search data ends 2026-11-20",
  );
});

Deno.test("queryHotPosts refuses an empty table", async () => {
  const { db } = fakeDb(null, []);
  await assertRejects(
    () => queryHotPosts(db, new Date("2026-12-07T17:00:00Z")),
    Error,
    "no blog pages",
  );
});

Deno.test("the file lists paths sorted, so a reorder is no change", () => {
  assertEquals(
    renderHotPostsFile(["/posts/b-ja/", "/posts/a-ja/"]),
    renderHotPostsFile(["/posts/a-ja/", "/posts/b-ja/"]),
  );
  assertEquals(
    parseHotPostsFile(renderHotPostsFile(["/posts/b-ja/", "/posts/a-ja/"])),
    ["/posts/a-ja/", "/posts/b-ja/"],
  );
});

// --- scripts/hot.ts ---------------------------------------------------------

const posts = [
  { url: "/posts/freeze-ja/", id: "202503a-pc-freeze", hot: false },
  { url: "/en/posts/freeze-en/", id: "202503a-pc-freeze", hot: false },
  { url: "/posts/ai-ja/", id: "202504-ai", hot: false },
  { url: "/en/posts/ai-en/", id: "202504-ai", hot: true },
  { url: "/posts/server-ja/", id: "202508c-what-is-server", hot: false },
  { url: "/en/posts/server-en/", id: "202508c-what-is-server", hot: false },
  { url: "/posts/lonely-ja/", hot: false, oldUrl: ["/posts/old-lonely-ja/"] },
];

function hotUrls(searchPaths: string[]): string[] {
  const { keys } = hotArticleKeys(posts, searchPaths);
  return posts.filter((p) => keys.has(articleKey(p)!)).map((p) => p.url);
}

Deno.test("a post hot from search makes every language version hot", () => {
  assertEquals(hotUrls(["/posts/freeze-ja/"]), [
    "/posts/freeze-ja/",
    "/en/posts/freeze-en/",
    "/posts/ai-ja/",
    "/en/posts/ai-en/",
  ]);
});

Deno.test("hot: true on one language version makes both hot", () => {
  assertEquals(hotUrls([]), ["/posts/ai-ja/", "/en/posts/ai-en/"]);
});

Deno.test("a post without an id stands alone, and old URLs still match", () => {
  assertEquals(hotUrls(["/posts/old-lonely-ja/"]), [
    "/posts/ai-ja/",
    "/en/posts/ai-en/",
    "/posts/lonely-ja/",
  ]);
});

Deno.test("search paths that match no post are reported", () => {
  const { unmatched } = hotArticleKeys(posts, [
    "/posts/freeze-ja/",
    "/posts/deleted-ja/",
  ]);
  assertEquals(unmatched, ["/posts/deleted-ja/"]);
});

Deno.test("parseHotPostsFile rejects a file of the wrong shape", () => {
  assertThrows(() => parseHotPostsFile('{"posts": "x"}'), Error, "posts");
  assertThrows(() => parseHotPostsFile('{"posts": [1]}'), Error, "posts");
  assertThrows(() => parseHotPostsFile("{}"), Error, "posts");
});

// The build reads this file at startup and stops if it does not parse. The
// cron writes it, so this catches a hand edit that broke it. Whether each path
// still names a post is not checked here: a post renamed since the cron last
// ran is the build's warning, not a reason to fail an unrelated pull request.
Deno.test("the committed data/hot-posts.json parses", async () => {
  parseHotPostsFile(await Deno.readTextFile("data/hot-posts.json"));
});
