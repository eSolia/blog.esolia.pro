# Hot posts

A post with the "hot" badge (人気 in Japanese, Hot in English) shows a small
amber label next to its title in post lists and in its header, and is listed
under **人気の記事 / Popular posts** on the blog home page. This page explains
how a post gets the badge, and how to set or remove it.

The home page section matters because the posts people find through search are
mostly older how-tos, and the home page's cards show only the six newest posts.
Without it, no hot post would be visible from the home page. It lists up to 6
hot posts, newest first, and disappears when none is hot
(`src/_includes/templates/top-hot-posts.vto`). Clicks on it reach Fathom as
`Post Link Click: hot-<lang>-<id>`, separate from the same post's card.

## How a post becomes hot

A post is hot when either of these is true:

- **Search data, leading.** It is one of the 3 posts with the most Google
  search clicks over the last 28 days of data, with at least 10 clicks.
- **Search data, rising.** It is one of the 2 other posts whose clicks grew
  the most: at least 10 clicks in the last 14 days, and at least twice its
  clicks in the 14 days before. A post with no clicks before needs only the 10.
- **By hand.** An editor ticked **ホット Hot** in the CMS, which writes
  `hot: true` to its front matter.

Hotness belongs to the article, not to one language version. If the Japanese or
the English version is hot, both show the badge. Language versions are matched
by their front matter `id`.

Clicks count, not impressions. An impression means the post was listed in
results; a click means someone chose it, which is what "人気" claims.

The rising route is there because the leaders change slowly. The same three
how-tos have led since the data starts, and a post people have only just
started finding would need weeks to catch up. Rising posts get the same badge;
`data/hot-posts.json` lists them under `rising` as well as in `posts`, and the
cron's commit message marks them `(rising)`.

## Where the data comes from

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}}}%%
flowchart LR
    GSC["Google Search Console"] -->|"daily, 06:00 JST"| ING["search-console-ingest Worker<br/>(esolia-2025)"]
    ING --> D1[("D1 search-intelligence<br/>search_performance")]
    D1 -->|"02:00 JST cron"| BW["blog-esolia-pro Worker"]
    BW -->|"commit when the list changes"| FILE["data/hot-posts.json"]
    FM["Front matter<br/>hot: true"] --> BUILD["Lume build<br/>(_config.ts)"]
    FILE --> BUILD
    BUILD --> SITE["Badges on<br/>esolia.co.jp/blog"]
```

1. esolia-2025's `search-console-ingest` Worker stores Search Console data in
   the D1 database `search-intelligence` every morning. The blog has been
   served at `esolia.co.jp/blog` since 2026-10-24, so its pages are in that
   data.
2. The blog Worker's nightly cron (17:00 UTC, 02:00 JST) already pushes a commit
   to `main` to rebuild the site. Before it does, it reads the search data
   (`worker/hot-posts.ts`) and writes the hot posts' paths to
   `data/hot-posts.json`: all of them under `posts`, which is what the build
   reads, and the rising ones again under `rising`. When the list is unchanged, the commit is the same
   empty "nightly rebuild trigger" commit as before.
3. The build reads the file, adds the posts marked `hot: true`, and links the
   language versions (`scripts/hot.ts`, called from `_config.ts`).

The repository is public, so the file holds post paths only, never click
counts.

## Mark a post hot by hand

1. Open the post in the CMS.
2. Under **Show Flags**, tick **ホット Hot**.
3. Save. Either language version is enough.

Untick it when the post no longer needs attention. A hand-set badge stays until
someone removes it.

## Remove a post from the search list

You can't, and shouldn't need to: the list follows the data and changes as
clicks change. Don't edit `data/hot-posts.json`; the cron overwrites it. If a
post should never show the badge, that's a new rule to add to
`scripts/hot.ts`.

## Change the rule

The numbers are in `HOT_RULE` in `worker/hot-posts.ts`:

| Setting            | Default | Meaning                                                     |
| ------------------ | ------- | ----------------------------------------------------------- |
| `limit`            | 3       | Most leaders at once                                        |
| `windowDays`       | 28      | Days of data counted, ending on the latest day              |
| `minClicks`        | 10      | Fewest clicks in the window for a leader                    |
| `rising.limit`     | 2       | Most rising posts at once, besides the leaders              |
| `rising.minClicks` | 10      | Fewest clicks in the window's second half for a rising post |
| `rising.minFactor` | 2       | Second half's clicks against the first half's, at least     |
| `maxDataAgeDays`   | 7       | Older data than this means the ingest stopped               |

Rising compares the two halves of `windowDays`, so keep it a multiple of 14:
halves of whole weeks keep a weekday pattern from looking like growth.

A change reaches the site after the Worker deploys and its next cron run.

## When the refresh fails

The rebuild still happens, and `data/hot-posts.json` keeps its last good list.
The cron run then throws `hot posts not refreshed: <reason>`, which shows as a
failed scheduled run in the `blog-esolia-pro` Worker's observability logs. It
fails this way when:

- the D1 query errors, or
- the latest search data is more than `maxDataAgeDays` old, which usually
  means esolia-2025's `search-console-ingest` Worker has stopped.

## Limits

- **English posts rarely qualify on their own.** In the 28 days to 2026-12-03,
  English blog posts got 1 search click in total, against 450 for Japanese
  posts. English pages show the badge mostly because their Japanese
  version is hot.
- **Google only.** Bing's API gives query totals without pages, so Bing clicks
  don't count.
- **Evergreen posts lead.** The leaders are ranked by total clicks, so
  long-standing how-to posts hold those places. The rising route is what lets
  other posts in.
- **Rising is noisy at small numbers.** 10 clicks in two weeks is a low bar,
  and one post shared in a forum can clear it. The badge then lasts only while
  the growth does: once the post's clicks are steady, it drops out of rising.
- **The CMS preview** reads the file when the CMS starts, so it can lag the
  live site by a day.
