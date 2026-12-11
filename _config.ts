// Must be first: restores MD5 to crypto.subtle for Lume's favicon/cache hashing
// on Deno 2.8+, which dropped MD5 from the native digest allowlist.
import "./_md5_shim.ts";

import lume from "lume/mod.ts";

// Load First, order does not matter
import attributes from "lume/plugins/attributes.ts";
import date from "lume/plugins/date.ts";
import { enUS } from "npm:date-fns@^4.1.0/locale/en-US";
import { ja } from "npm:date-fns@^4.1.0/locale/ja";
import { getGitDate } from "lume/core/utils/date.ts";
import { normalizeByline } from "./scripts/byline.ts";
import {
  articleKey,
  hotArticleKeys,
  parseHotPostsFile,
} from "./scripts/hot.ts";
// import { time } from "node:console";
// import { getCurrentVersion } from "lume/core/utils/lume_version.ts";
import jsonLd from "lume/plugins/json_ld.ts";
import readingInfo from "lume/plugins/reading_info.ts";
import metas from "lume/plugins/metas.ts";
import multilanguage from "lume/plugins/multilanguage.ts";
import { parse as parseYaml } from "lume/deps/yaml.ts";
import { Page } from "lume/core/file.ts";
import { renderCard } from "./scripts/og/card.ts";
import { cardColor, LOOKBACK, pickColor } from "./scripts/og/palette.ts";
import nav from "lume/plugins/nav.ts";
import pagefind from "lume/plugins/pagefind.ts";
import plaintext from "lume/plugins/plaintext.ts";
import redirects from "lume/plugins/redirects.ts";
import prism from "lume/plugins/prism.ts";
import "npm:prismjs@1.30.0/components/prism-git.js";
import "npm:prismjs@1.30.0/components/prism-json.js";
import "npm:prismjs@1.30.0/components/prism-markup.js";
import "npm:prismjs@1.30.0/components/prism-sql.js";
import "npm:prismjs@1.30.0/components/prism-yaml.js";
import "npm:prismjs@1.30.0/components/prism-bash.js";
import "npm:prismjs@1.30.0/components/prism-css.js";
import "npm:prismjs@1.30.0/components/prism-javascript.js";
import "npm:prismjs@1.30.0/components/prism-typescript.js";
import "npm:prismjs@1.30.0/components/prism-powershell.js";
import "npm:prismjs@1.30.0/components/prism-shell-session.js";
import "npm:prismjs@1.30.0/components/prism-json5.js";

// CSS + JS + source maps
import esbuild from "lume/plugins/esbuild.ts";
import googleFonts from "lume/plugins/google_fonts.ts";
import tailwindcss from "lume/plugins/tailwindcss.ts";
import source_maps from "lume/plugins/source_maps.ts";

// Modify URLs
import basePath from "lume/plugins/base_path.ts";
import resolveUrls from "lume/plugins/resolve_urls.ts";
// import checkUrls from "lume/plugins/check_urls.ts";

// Images
import favicon from "lume/plugins/favicon.ts";
import svgo from "lume/plugins/svgo.ts";
import picture from "lume/plugins/picture.ts";
import transformImages from "lume/plugins/transform_images.ts";

// Markdown
import title from "https://cdn.jsdelivr.net/gh/lumeland/markdown-plugins@v0.11.0/title.ts";
import toc from "https://cdn.jsdelivr.net/gh/lumeland/markdown-plugins@v0.11.0/toc.ts";
import image from "https://cdn.jsdelivr.net/gh/lumeland/markdown-plugins@v0.11.0/image.ts";
import footnotes from "https://cdn.jsdelivr.net/gh/lumeland/markdown-plugins@v0.11.0/footnotes.ts";
import { alert } from "npm:@mdit/plugin-alert@2.0.1";

// Utils
import {
  cssBanner,
  deferPagefind,
  externalLinksIcon,
  shuffle,
} from "hibana/mod.ts";

// Assets in HTML
import icons from "lume/plugins/icons.ts";
import inline from "lume/plugins/inline.ts";

// Generate files with URLs
import feed from "lume/plugins/feed.ts";
import sitemap from "lume/plugins/sitemap.ts";

// Checks
// import seo from "https://raw.githubusercontent.com/timthepost/cushytext/refs/heads/main/src/_plugins/seo/mod.ts";

// Final minification and compression
import minify_html from "lume/plugins/minify_html.ts";
import brotli from "lume/plugins/brotli.ts";

// Change markdown-it configuration

const markdown = {
  options: {
    typographer: true,
    breaks: true,
    xhtmlOut: false,
  },
};

const site = lume({
  src: "./src",
  // The blog is served from esolia.co.jp/blog: esolia-2025's Worker forwards
  // /blog/* over a service binding, stripping the prefix before dispatch. The
  // `/blog` path here is what drives `base_path` (below) to prefix every
  // root-relative URL in the built HTML, and what `metas()` builds canonicals
  // and hreflang from. `_site/` layout is unchanged — the prefix exists only in
  // the emitted URLs. Note `lume -s` overwrites this with http://hostname:port
  // (see core/utils/cli_options.ts), so the CMS preview is unaffected.
  location: new URL("https://esolia.co.jp/blog"),
  server: {
    hostname: "127.0.0.1",
    port: 3000,
  },
}, {
  markdown,
  // InfoSec: escape every template interpolation by default. (OWASP A03)
  //
  // Lume's default is `autoescape: false`, so every `{{ value }}` rendered
  // author-supplied text as raw markup. A post titled
  // `x</script><script>alert(2)</script>` produced a live script in the post
  // <h1> — verified by building exactly that. The CSP does not stop it
  // (script-src allows 'unsafe-inline') and the blog shares the esolia.co.jp
  // origin with the main site, so this was worth closing properly. See #366.
  //
  // With this on, output that is deliberately HTML has to opt out with
  // `|> safe`, and each of those carries a comment saying why its value is
  // trusted. That inversion is the point: raw output becomes the exception a
  // reviewer can see, instead of the default nobody notices.
  //
  // All three options are passed rather than just `autoescape`, so this cannot
  // depend on the plugin deep-merging them. `useWith: true` is what lets
  // templates write `{{ title }}` instead of `{{ it.title }}`; losing it would
  // break every template in the site at once.
  vento: {
    options: {
      dataVarname: "it",
      useWith: true,
      autoescape: true,
    },
  },
});

// True when serving the CMS. LumeCMS restarts Lume after every Publish, Save
// state and Update, and the editor waits until the rebuild finishes, so the
// search index, feeds, sitemap, git dates and image variants, none of which
// the editor preview needs, are skipped. The production Cloudflare build (no
// LUME_CMS) still emits everything.
//
// Set by the `cms` task in deno.json, which the VPS runs. Lume sets LUME_CMS
// itself too, but only in its CMS plugin, AFTER this file has loaded, so
// relying on that left `isCms` false here and every gate below inactive; the
// archive generators, which read it at render time, were the only part that
// worked.
const isCms = Deno.env.get("LUME_CMS") === "true";

// Load First, order does not matter
site.use(attributes());
site.use(date({ locales: { enUS, ja } }));
site.use(readingInfo());
site.use(multilanguage({
  languages: ["ja", "en"],
  defaultLanguage: "ja",
}));
// Canonical tags.
//
// src/_data/tagaliases.yml lists every retired tag name and the tag that
// replaced it. This rewrites `tags` on every page so a retired name can never
// become a live tag again, whichever way the content was authored — the CMS,
// a direct edit, or a copy-paste from an older post.
//
// It is not only tidiness. A retired name that comes back generates a tag page
// at the same URL as its own redirect, and Lume fails the build with a
// duplicate output path. Normalising here means an author simply cannot
// produce that state.
//
// A preprocessor rather than a processor: this has to run before the tag,
// author and category pages are generated from `search.values("tags")`.
const tagAliases = parseYaml(
  await Deno.readTextFile(
    new URL("./src/_data/tagaliases.yml", import.meta.url),
  ),
) as Record<string, Record<string, string[]>>;

/** retired name -> canonical, per language */
const canonicalTag: Record<string, Record<string, string>> = {};
for (const [lang, groups] of Object.entries(tagAliases ?? {})) {
  canonicalTag[lang] = {};
  for (const [canon, retired] of Object.entries(groups ?? {})) {
    for (const old of retired ?? []) canonicalTag[lang][old] = canon;
  }
}

/** Loose match, so "Microsoft 365" and "Microsoft-365" count as the same name. */
function taxonomyKey(value: string): string {
  return value.replace(/[\s\-_]/g, "").toLowerCase();
}

site.preprocess([".md"], (pages) => {
  // Categories are the coarse axis and tags the fine one, so a tag must never
  // repeat a category name. Authors kept adding "Troubleshooting" or "Windows"
  // as tags when those already exist as categories, which pushes duplicates of
  // the category list into the tag list and makes the tag cloud useless for
  // finding anything specific.
  //
  // The category set is collected from the pages themselves rather than
  // hard-coded, so adding a category automatically reserves its name.
  const categories: Record<string, Set<string>> = {};
  for (const page of pages) {
    const lang = page.data.lang as string;
    const category = page.data.category as string | undefined;
    if (!lang || !category) continue;
    (categories[lang] ??= new Set()).add(taxonomyKey(category));
  }

  for (const page of pages) {
    const lang = page.data.lang as string;
    const map = canonicalTag[lang];
    const reserved = categories[lang];
    const tags = page.data.tags;
    if (!Array.isArray(tags)) continue;

    const seen = new Set<string>();
    const canonical: string[] = [];
    for (const tag of tags) {
      const name = map?.[tag as string] ?? (tag as string);
      // A tag that names a category adds nothing: the post is already listed
      // under that category, and the duplicate only clutters the tag list.
      if (reserved?.has(taxonomyKey(name))) continue;
      // Two retired names can collapse onto the same canonical tag, so dedupe.
      if (!seen.has(name)) {
        seen.add(name);
        canonical.push(name);
      }
    }
    page.data.tags = canonical;
  }
});

site.use(nav());
if (!isCms) {
  site.use(pagefind({
    ui: {
      containerId: "search",
      showImages: false,
      showEmptyFilters: true,
      resetStyles: false,
      showSubResults: true,
    },
  }));
}
site.use(plaintext());
site.use(redirects());
site.use(prism({
  theme: [
    {
      name: "default",
      cssFile: "styles.css",
      placeholder: "/* light-theme-here */",
    },
    {
      name: "okaidia",
      cssFile: "styles.css",
      placeholder: "/* dark-theme-here */",
    },
  ],
}));

// CSS + JS + source maps
site.use(esbuild({
  options: {
    bundle: true,
    splitting: true,
    minify: true,
  },
}));
// The JA font CSS is assembled from TWO calls, because `subsets` and
// `ignoredSubsets` apply per call rather than per family, and the two families
// need opposite treatment. Both write to fonts-ja.css.
//
// Call 1 — the Latin half. IBM Plex Sans (not Plex Sans JP), Latin subset only.
// This is the same face the English side uses, so Latin inside Japanese text —
// product names, "AI", "IT", numerals, the whole site chrome — renders
// identically on both sides instead of being a second typeface.
site.use(googleFonts({
  cssFile: "fonts-ja.css",
  fontsFolder: "fonts-ja",
  subsets: ["latin"],
  fonts: {
    textface:
      "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,100..700;1,100..700&display=swap",
    codeface:
      "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,600;1,400;1,600&display=swap",
  },
}));
// Call 2 — the Japanese half. Noto Sans JP is one of only 8 JA families on
// Google Fonts with a variable axis, so one set of subsets covers every weight
// instead of one set per weight (IBM Plex Sans JP has no variable axis, which
// is why four weights of it cost 6.2MB and 487 files).
//
// Its own Latin/cyrillic/vietnamese subsets are dropped: Plex owns Latin via
// the font stack, so downloading Noto's would be dead weight that never wins.
site.use(googleFonts({
  cssFile: "fonts-ja.css",
  fontsFolder: "fonts-ja",
  ignoredSubsets: ["latin", "latin-ext", "cyrillic", "vietnamese"],
  fonts: {
    jpface:
      "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap",
  },
}));
site.use(googleFonts({
  cssFile: "fonts-en.css",
  fontsFolder: "fonts-en",
  ignoredSubsets: [
    "cyrillic",
    "cyrillic-ext",
    "vietnamese",
    "latin-ext",
    "greek",
  ],
  fonts: {
    textface:
      "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,100..700;1,100..700&display=swap",
    codeface:
      "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,600;1,400;1,600&display=swap",
  },
}));
site.use(tailwindcss({
  minify: true,
}));
site.use(source_maps());

// Modify URLs

// googleFonts emits document-relative `url("fonts-xx/…")` in its @font-face
// rules, which resolves against the page using the stylesheet and so breaks on
// any URL below the root. It also creates the stylesheet page from inside its
// own `site.process()`, i.e. after Lume has already fixed the page list for
// extension-filtered processors — so `[".css"]` processors never see it, and
// that includes the one `base_path` installs. Hence the explicit `site.url()`
// here (which yields `/blog/fonts-xx/`) rather than leaving the prefix to
// `base_path`, and hence an unfiltered `site.process` so the page is in scope.
//
// This replaces two `afterBuild` sed scripts. `afterBuild` ran long after
// `base_path`, so their output was an unprefixed `/fonts-xx/…` that 404s
// under /blog. Doing it in-pipeline also drops the hardcoded `_site/` dest and
// the darwin/linux sed divergence.
//
// The optional quote group is not polish: tailwindcss(minify) has already
// stripped the quotes by this point (`url(fonts-ja/…)`), and cssBanner puts
// them back further down the pipeline. Match both forms or this silently
// no-ops — which is what a quotes-only pattern does here.
site.process((pages) => {
  for (const page of pages) {
    if (!/^\/fonts-(?:en|ja)\.css$/.test(page.data.url ?? "")) continue;
    page.text = page.text.replace(
      /url\((["']?)(fonts-(?:en|ja))\//g,
      (_match, quote: string, folder: string) =>
        `url(${quote}${site.url(`/${folder}/`)}`,
    );
  }
});

// picture() and transformImages() MUST run BEFORE basePath(), which is the
// opposite of what lume/plugin-order wants — hence the suppression.
//
// picture records each <img src> and later matches it against every file's
// `outputPath` to tag which images need variants built (plugins/picture.ts,
// `processPictureImages`). base_path rewrites src to /blog/uploads/… but does
// NOT restructure the output, so outputPath stays /uploads/…. In Lume's
// mandated order the two never match: no file is tagged, transformImages
// reports "No images to transform found", no variant is built, and every
// srcset points at files that do not exist. That is broken images on every
// listing page, and it is silent — a warning, not an error.
//
// Running picture first means it sees and matches the unprefixed /uploads/…
// path, the variants get built, and base_path then prefixes both `src` and
// `srcset` afterwards (modify_urls handles srcset and imagesrcset explicitly).
//
// This ordering was equally wrong before the /blog move, but harmless: with no
// path on `location`, base_path was a no-op and left src alone. Giving
// `location` a path is what turned it into a visible bug.
//
// Skipped under the CMS. The editor preview needs no responsive variants: each
// <img> keeps its original src, and the `transform-images` attribute is simply
// left unused. The variants were three quarters of the files the CMS rebuilt
// (1,483 of ~2,000), and that rebuild runs after every Publish, Save state and
// Update, because LumeCMS restarts Lume for those. Production is unchanged.
if (!isCms) {
  site.use(picture(/* Options */));
  site.use(transformImages());
}

// deno-lint-ignore lume/plugin-order
site.use(basePath());
site.use(resolveUrls());
// site.use(checkUrls({
//   external: true,
// }));

// Images
site.use(favicon({
  favicons: [
    {
      url: "/favicon.ico",
      size: [48],
      rel: "icon",
      format: "ico",
    },
    {
      url: "/apple-touch-icon.png",
      size: [180],
      rel: "apple-touch-icon",
      format: "png",
    },
    {
      url: "/android-chrome-192x192.png",
      size: [192],
      rel: "icon",
      format: "png",
    },
    {
      url: "/android-chrome-512x512.png",
      size: [512],
      rel: "icon",
      format: "png",
    },
    {
      url: "/favicon-16x16.png",
      size: [16],
      rel: "icon",
      format: "png",
    },
    {
      url: "/favicon-32x32.png",
      size: [32],
      rel: "icon",
      format: "png",
    },
  ],
}));
site.use(svgo());

// metas runs after asset plugins (esbuild/fonts/tailwind/images/basePath) so it
// sees final, processed URLs — required ordering per lume/plugin-order (Lume 3.2).
// A page marked `noindex: true` gets a noindex robots tag from metas() and is
// left out of the sitemap. The flag is needed because `metas.robots: false` in
// an English page's frontmatter is overridden by the `en.metas` block in
// src/_data.yml once multilanguage() merges it.
site.preprocess([".html"], (pages) => {
  for (const page of pages) {
    if (page.data.noindex === true) {
      // `noindex_follow` keeps the links crawlable: tag listings are left out
      // of the index, but the posts they list should still be found from them.
      const robots = page.data.noindex_follow === true
        ? "noindex, follow"
        : false;
      page.data.metas = { ...page.data.metas, robots };
    }
  }
});
site.use(metas());

// jsonLd must run here for exactly the same reason, and used to run near the
// top of this file, before basePath. base_path does not rewrite the contents of
// a <script type="application/ld+json"> block — modify_urls only touches href,
// src, srcset, imagesrcset and form action — so every structured-data `url` and
// `image` was emitted without the /blog prefix. On a post that meant advertising
// a URL that 301s and an image that 404s, to every consumer of structured data,
// while the og: tags right next to it were correct because metas already ran
// late. Same class of bug as the font CSS, Pagefind and picture ordering.
site.use(jsonLd());

// InfoSec: JSON for an inline <script> element.
//
// JSON.stringify does NOT make a value safe to place inside <script>. Script
// contents are raw text, so a string containing "</script>" closes the element
// early and whatever follows runs as markup. Every JSON-LD block here carries
// author-supplied text — titles, descriptions, author names, photo credits —
// and both processors below re-serialise it, so a post titled
// `x</script><script>alert(1)</script>` executed script on the published page.
// Verified by building exactly that, before this was added. (OWASP A03.)
//
// Escaping `<`, `>` and `&` as \uXXXX yields JSON that parses to the identical
// value but can never form a closing tag. U+2028 and U+2029 are escaped too:
// they are legal in JSON strings but were line terminators in JavaScript
// source, which matters to any consumer that evaluates rather than parses.
function scriptSafeJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

// Re-apply the base path to first-party URLs inside the JSON-LD.
//
// json_ld resolves each URL with `new URL(value, site.url(data.url, true))`.
// The base it passes is correct (…/blog/en/posts/x/), but the values coming
// from `=url` and `=image` are ROOT-relative ("/en/posts/x/"), and a
// root-relative path resolves against the origin and discards the base path.
// Result: structured data advertised https://esolia.co.jp/en/posts/x/ (a 301)
// and an image at /uploads/… (a 404), while the og: tags beside it were right,
// because metas resolves differently. Moving this plugin later does not help —
// the value is wrong before ordering ever comes into it.
//
// Only keys that name a first-party resource are rewritten. `sameAs` is
// deliberately excluded: those are external profile URLs and prefixing them
// would corrupt them.
const JSONLD_FIRST_PARTY_KEYS = new Set([
  "url",
  "image",
  "@id",
  "logo",
  "contentUrl",
  "thumbnailUrl",
]);

site.process([".html"], (pages) => {
  const base = site.url("/"); // "/blog/" in production, "/" under `lume -s`
  if (base === "/") return;
  const origin = site.options.location.origin;
  const unprefixed = `${origin}/`;
  const prefixed = `${origin}${base}`;

  const rewrite = (key: string | undefined, value: unknown): unknown => {
    if (Array.isArray(value)) return value.map((v) => rewrite(key, v));
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map((
          [k, v],
        ) => [k, rewrite(k, v)]),
      );
    }
    if (
      typeof value === "string" && key && JSONLD_FIRST_PARTY_KEYS.has(key) &&
      value.startsWith(unprefixed) && !value.startsWith(prefixed)
    ) {
      return prefixed + value.slice(unprefixed.length);
    }
    return value;
  };

  for (const page of pages) {
    const scripts = page.document?.querySelectorAll(
      'script[type="application/ld+json"]',
    );
    for (const el of scripts ?? []) {
      const raw = el.textContent;
      if (!raw) continue;
      try {
        el.textContent = scriptSafeJson(rewrite(undefined, JSON.parse(raw)));
      } catch {
        // Malformed JSON-LD is the json_ld plugin's problem, not ours; leave it
        // untouched rather than replacing it with something worse.
      }
    }
  }
});

// Photo credit, carried in structured data rather than on the page.
//
// The post page does not display the credited photo (`image` is the Open
// Graph card, `image_top` the index thumbnail), so a visible credit there named
// an image the reader could not see. It lives here instead: `image` is upgraded
// from a bare URL to a schema.org ImageObject carrying the credit, which is
// what Google reads for image licence details.
//
// Registered after the base-path fixup above, so `image` is already the
// correct prefixed URL by the time it is wrapped. The credit's own links are
// external (the photographer, the source page) and correctly left alone by
// that fixup — they neither match its keys nor start with this origin.
//
// Only when `image_credit` carries a name or a source. Without a credit the
// plain URL stays, which is valid and all a crawler needs.
interface ImageCredit {
  name?: string;
  url?: string;
  source?: string;
  source_url?: string;
}

// Licence pages for sources that publish one licence for everything they
// host, so the ImageObject can state it. Adobe Express is deliberately absent:
// staff images come from it, but the posts do not record which asset, and
// there is no single public licence URL to claim on its behalf.
const SOURCE_LICENSE: Record<string, string> = {
  pexels: "https://www.pexels.com/license/",
  unsplash: "https://unsplash.com/license",
};

// Sources whose image eSolia made. `image` on an Adobe Express post is the
// social card staff compose from the stock photo (tint, post title, logo), and
// "eSolia" is a photo staff took. With no photographer named, the creator is
// the company; Search Console reports an ImageObject without one as "Missing
// field creator". Unsplash, Pexels and Wikimedia Commons are absent: a credit
// from those with no name does not say who made the image, so none is claimed.
const STAFF_MADE_SOURCES = new Set(["adobe express", "esolia"]);

// The same entity as ESOLIA_ORG below. Written with the main-site @id here
// because this runs after the base-path fixup, like the publisher.
const ESOLIA_CREATOR = {
  "@type": "Organization",
  "@id": "https://esolia.co.jp/#organization",
  name: "eSolia Inc.",
  url: "https://esolia.co.jp",
};

site.process([".html"], (pages) => {
  for (const page of pages) {
    const credit = page.data.image_credit as ImageCredit | undefined;
    // A stock photo (Adobe Express) names no photographer, so a credit with
    // only a source is still a credit: it becomes creditText. The creator is
    // then eSolia where the source says so (see STAFF_MADE_SOURCES).
    if (!credit?.name && !credit?.source) continue;

    const scripts = page.document?.querySelectorAll(
      'script[type="application/ld+json"]',
    );
    for (const el of scripts ?? []) {
      const raw = el.textContent;
      if (!raw) continue;
      try {
        const data = JSON.parse(raw);
        if (typeof data.image !== "string") continue;
        data.image = {
          "@type": "ImageObject",
          contentUrl: data.image,
          url: data.image,
          creditText: [credit.name, credit.source].filter(Boolean).join(
            " / ",
          ),
          ...(credit.name
            ? {
              creator: {
                "@type": "Person",
                name: credit.name,
                ...(credit.url ? { url: credit.url } : {}),
              },
            }
            : STAFF_MADE_SOURCES.has(credit.source?.toLowerCase() ?? "")
            ? { creator: ESOLIA_CREATOR }
            : {}),
          ...(credit.source_url
            ? { acquireLicensePage: credit.source_url }
            : {}),
          // The photographer keeps the copyright under these licences.
          ...(credit.name ? { copyrightNotice: credit.name } : {}),
          ...(SOURCE_LICENSE[credit.source?.toLowerCase() ?? ""]
            ? { license: SOURCE_LICENSE[credit.source!.toLowerCase()] }
            : {}),
        };
        el.textContent = scriptSafeJson(data);
      } catch {
        // As above: leave malformed JSON-LD alone.
      }
    }
  }
});

// Publisher and author links in the structured data.
//
// The blog lives at esolia.co.jp/blog, so its publisher is the same entity the
// main site describes as https://esolia.co.jp/#organization. Reusing that @id,
// with the main site's name and logo, tells search engines the blog belongs to
// the company rather than to a separate "eSolia" with no URL. KEEP IN STEP with
// the Organization in esolia-2025's JSON-LD.
//
// Added here, after the base-path fixup, because that fixup prefixes /blog to
// every first-party url, @id and logo, which would turn these main-site URLs
// into blog URLs that do not exist.
//
// BlogPosting authors also get the URL of their author page; Google's Rich
// Results Test lists a missing author url as an issue.
// OpenGraph's article:* tags are properties (<meta property="article:…">),
// but metas() writes every key it does not know as name=. Parsers that follow
// the OpenGraph protocol strictly read only property=.
site.process([".html"], (pages) => {
  for (const page of pages) {
    for (
      const meta of page.document?.querySelectorAll('meta[name^="article:"]') ??
        []
    ) {
      const name = meta.getAttribute("name")!;
      meta.removeAttribute("name");
      meta.setAttribute("property", name);
    }
  }
});

// og:locale:alternate, from the hreflang alternates multilanguage() already
// wrote, so social parsers learn the other language exists. Derived from the
// links rather than recomputed, so the two can never disagree.
const OG_LOCALE: Record<string, string> = { ja: "ja_JP", en: "en_US" };
site.process([".html"], (pages) => {
  for (const page of pages) {
    const document = page.document;
    const own = document?.querySelector('meta[property="og:locale"]');
    if (!document || !own) continue;
    const links = document.querySelectorAll(
      'link[rel="alternate"][hreflang]',
    );
    let anchor = own;
    for (const link of links) {
      const locale = OG_LOCALE[link.getAttribute("hreflang") ?? ""];
      if (!locale || locale === own.getAttribute("content")) continue;
      const meta = document.createElement("meta");
      meta.setAttribute("property", "og:locale:alternate");
      meta.setAttribute("content", locale);
      anchor.after(meta);
      anchor = meta;
    }
  }
});

interface Crumb {
  name: string;
  path: string;
}

/**
 * Percent-encode a path exactly once. Page URLs arrive both ways: a post's
 * `url` is raw ("/posts/20261006-添付ファイルの罠-ja/") while a generated
 * page's is already encoded, so a plain encodeURI() double-encoded those.
 */
function encodePath(path: string): string {
  try {
    return encodeURI(decodeURI(path));
  } catch {
    return encodeURI(path); // a lone "%" that is not an escape
  }
}

/** Breadcrumb trail for a page, as names and unprefixed root-relative paths. */
function breadcrumbTrail(data: Lume.Data): Crumb[] {
  const prefix = data.lang === "en" ? "/en" : "";
  const home: Crumb = { name: data.site?.title ?? "", path: `${prefix}/` };
  const url = typeof data.url === "string" ? data.url : "";
  const title = typeof data.title === "string" ? data.title : "";
  if (data.type === "post") {
    const trail = [home];
    if (typeof data.category === "string" && data.category) {
      trail.push({
        name: data.category,
        path: `${prefix}/category/${data.category}/`,
      });
    }
    trail.push({ name: title, path: url });
    return trail;
  }
  if (["category", "tag", "author"].includes(data.type as string)) {
    return [home, { name: title, path: url }];
  }
  if (url.startsWith(`${prefix}/archive/`) && !data.type) {
    return [home, { name: data.i18n?.archive?.title ?? title, path: url }];
  }
  return [];
}

const ESOLIA_ORG = {
  "@type": "Organization",
  "@id": "https://esolia.co.jp/#organization",
  name: "eSolia Inc.",
  alternateName: "株式会社イソリア",
  url: "https://esolia.co.jp",
  logo: "https://esolia.co.jp/assets/logo_horiz_darkblue_bgtransparent.svg",
};

site.process([".html"], (pages) => {
  for (const page of pages) {
    const scripts = page.document?.querySelectorAll(
      'script[type="application/ld+json"]',
    );
    for (const el of scripts ?? []) {
      const raw = el.textContent;
      if (!raw) continue;
      try {
        const data = JSON.parse(raw);
        data.publisher = ESOLIA_ORG;
        // Each language's home is a Blog within the company's WebSite (the
        // main site already declares #website), and each post is part of
        // its language's Blog. Without this the home claimed to be a
        // WebSite of its own, a second site on the same domain.
        const blogId = `${
          site.url(page.data.lang === "en" ? "/en/" : "/", true)
        }#blog`;
        if (page.data.id === "home") {
          data["@type"] = "Blog";
          data["@id"] = blogId;
          data.isPartOf = {
            "@type": "WebSite",
            "@id": "https://esolia.co.jp/#website",
            url: "https://esolia.co.jp",
          };
        } else if (data["@type"] === "BlogPosting") {
          data.isPartOf = { "@type": "Blog", "@id": blogId };
        }
        const author = data.author;
        if (
          data["@type"] === "BlogPosting" && author?.["@type"] === "Person" &&
          typeof author.name === "string" && author.name
        ) {
          const prefix = page.data.lang === "en" ? "/en" : "";
          author.url = site.url(
            encodePath(`${prefix}/author/${author.name}/`),
            true,
          );
        }
        if (data["@type"] === "BlogPosting" && typeof data.url === "string") {
          data.mainEntityOfPage = { "@type": "WebPage", "@id": data.url };
        }
        el.textContent = scriptSafeJson(data);

        // Breadcrumbs, as a second block beside the page's own. Posts read
        // blog › category › post; listings blog › listing. The blog home has
        // none, and nothing else is a page a reader navigates to by path.
        const trail = breadcrumbTrail(page.data);
        if (trail.length > 1) {
          const crumbs = page.document!.createElement("script");
          crumbs.setAttribute("type", "application/ld+json");
          crumbs.textContent = scriptSafeJson({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: trail.map((crumb, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: crumb.name,
              item: site.url(encodePath(crumb.path), true),
            })),
          });
          el.after(crumbs);
        }
      } catch {
        // As above: leave malformed JSON-LD alone.
      }
    }
  }
});

// Markdown
site.use(title());
// Pinned to 0.11.0 deliberately — do not bump without reading this.
//
// 0.11.1 switched the heading slugifier to Lume's, whose `alphanumeric: true`
// default strips every non-ASCII character. That collapsed all Japanese
// headings to the collision-counter IDs `h_`, `h_-`, `h_--1` … — meaningless
// as anchors and, worse, ORDER-dependent: inserting one heading renumbered
// every anchor below it, silently breaking links previously shared into the
// page. 0.11.1 also began prefixing any slug not starting with an ASCII
// letter with `h_`, which no slugify option can opt out of.
//
// 0.11.0 still resolves `defaults.slugify` to the plugin's own
// `encodeURIComponent(text.trim().toLowerCase().replace(/\s+/g, "-"))`, which
// is what every existing anchor on this site was built with. Staying here
// keeps all of them byte-identical while still taking the footnote fixes from
// 0.9.0 through 0.11.0.
site.use(toc());
site.use(image());
site.use(footnotes());
// Alert callout titles, localized per page.
//
// The plugin hard-codes the English word from the markup (`> [!NOTE]` renders
// "Note"), so a Japanese post showed an English label. `titleRenderer` gets
// the markdown-it `env`, which Lume populates with the page's data, so the
// label can be resolved from that page's own i18n strings — no second plugin
// registration and no post-processing pass over the built HTML.
//
// The option name is version-sensitive and fails silently when wrong. 0.17.0
// read `titleRender` while its docs said `titleRenderer`; 2.0.1 reads
// `titleRenderer`, matching the docs again. Passing the wrong one does not
// error — the titles just revert to the English defaults. If this is ever
// bumped again, check which name the shipped code actually reads.
interface AlertToken {
  markup: string;
  content: string;
}
interface AlertEnv {
  data?: { page?: { data?: { i18n?: { alert?: Record<string, string> } } } };
}

// `howto` is ours, not a GitHub alert type. It rides on this plugin rather
// than on a new markdown-it container because the plugin already tokenizes
// its body as markdown, so an author writes an ordinary numbered list and
// gets a real <ol> — which is the whole point. Authors were previously
// writing `{{ comp.icon(...) }} How to Operate` followed by a bare list, and
// under CommonMark that list is a lazy continuation of the preceding
// paragraph: it rendered as "<br> 1." literal text, not a list at all.
const ALERT_NAMES = [
  "note",
  "tip",
  "important",
  "warning",
  "caution",
  "howto",
];

/** The wrapper class and element differ for `howto`; everything else is a GitHub-style callout. */
function alertKind(tokens: AlertToken[], index: number): string {
  return (tokens[index].markup ?? "").toLowerCase();
}

site.hooks.addMarkdownItPlugin(alert, {
  alertNames: ALERT_NAMES,

  // A procedure is a section of steps, not an aside, so `howto` gets
  // <section> + <ol> rather than the callout <div>. There is no dedicated
  // HTML element for a procedure; <ol> is the semantic part and the plugin
  // produces it from the author's markdown. The <section> is left unnamed on
  // purpose: these repeat many times per page, so giving each one an
  // accessible name would flood a screen reader's landmark and heading lists
  // with identical entries.
  openRenderer(tokens: AlertToken[], index: number): string {
    const kind = alertKind(tokens, index);
    return kind === "howto"
      ? `<section class="howto">`
      : `<div class="markdown-alert markdown-alert-${kind}">`;
  },

  closeRenderer(tokens: AlertToken[], index: number): string {
    return alertKind(tokens, index) === "howto" ? `</section>` : `</div>`;
  },

  titleRenderer(
    tokens: AlertToken[],
    index: number,
    _options: unknown,
    env: AlertEnv | undefined,
  ): string {
    const token = tokens[index];
    const key = alertKind(tokens, index);
    // Fall back to the word the author typed, so an unrecognized or
    // untranslated alert degrades to the English label rather than to empty.
    const label = env?.data?.page?.data?.i18n?.alert?.[key] ??
      token.content ?? key;
    const escaped = label
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
    const cls = key === "howto" ? "howto-title" : "markdown-alert-title";
    return `<p class="${cls}">${escaped}</p>`;
  },
});

// Utils
site.use(cssBanner({
  message: "===rickcogley - css jokes are always in style===",
}));
site.use(shuffle());

// Assets in HTML
site.use(icons());
site.use(inline());

// Generate files with URLs
if (!isCms) {
  site.use(feed({
    output: ["/feed.ja.xml", "/feed.ja.json"],
    query: "type=post lang=ja",
    sort: "date=desc",
    limit: 0,
    info: {
      title: "=site.title",
      description: "=site.description",
      published: new Date(),
      lang: "ja",
      hubs: ["https://pubsubhubbub.appspot.com/"],
      generator: true,
      authorName: "=site.author",
    },
    items: {
      title: "=title",
      description: "=description",
      published: "=date",
      updated: "=last_modified",
      lang: "ja",
      image: "=image",
      authorName: "=author",
    },
  }));
  site.use(feed({
    output: ["/feed.en.xml", "/feed.en.json"],
    query: "type=post lang=en",
    sort: "date=desc",
    limit: 0,
    info: {
      title: "=en.site.title",
      description: "=en.site.description",
      published: new Date(),
      lang: "en",
      hubs: ["https://pubsubhubbub.appspot.com/"],
      generator: true,
      authorName: "=en.site.author",
    },
    items: {
      title: "=title",
      description: "=description",
      published: "=date",
      updated: "=last_modified",
      lang: "en",
      image: "=image",
      authorName: "=author",
    },
  }));

  // Enrich JSON feeds with tags, summary and photo from post metadata
  // (The feed plugin doesn't support custom fields, so we post-process)
  //
  // `banner_image` (JSON Feed 1.1) is the post's plain photo, `image_top`.
  // `image` stays the social card, which has the title printed on it; the main
  // site lists posts beside their titles and wants the photo (#538).
  site.process(function enrichFeedJson() {
    // Build lookup of post metadata keyed by full URL
    const postMeta = new Map<
      string,
      { category: string; tags: string[]; description: string; photo: string }
    >();

    for (const data of site.search.pages("type=post")) {
      const fullUrl = site.url(data.url as string, true);
      postMeta.set(fullUrl, {
        category: (data.category as string) || "",
        tags: (data.tags as string[]) || [],
        description: (data.description as string) || "",
        photo: typeof data.image_top === "string" && data.image_top
          ? site.url(data.image_top, true)
          : "",
      });
    }

    // Find and enrich JSON feed pages
    for (const page of site.pages) {
      const pageUrl = page.data.url as string;
      if (pageUrl?.endsWith(".json") && pageUrl?.includes("feed")) {
        try {
          const content = page.content as string;
          const feedJson = JSON.parse(content);
          if (feedJson.items) {
            for (const item of feedJson.items) {
              const meta = postMeta.get(item.url);
              if (meta) {
                item.tags = meta.category
                  ? [meta.category, ...meta.tags]
                  : [...meta.tags];
                if (meta.description) {
                  item.summary = meta.description;
                }
                if (meta.photo) {
                  item.banner_image = meta.photo;
                }
              }
            }
            page.content = JSON.stringify(feedJson);
          }
        } catch {
          // Skip pages with non-parseable content
        }
      }
    }
  });
  site.use(sitemap({
    // Pages marked `noindex: true` (thank-you, tag listings) are not
    // advertised here either. `unlisted!=true` is the plugin's own default
    // and has to be restated: it keeps the redirect stubs for retired tag and
    // author names out.
    query: "unlisted!=true noindex!=true",
    filename: "sitemap.xml",
    sort: "lastmod=desc",
    // lastmod/priority moved under `items` in Lume 3.2's sitemap plugin, which
    // now requires a leading `=` to reference a page-data field (a bare string is
    // treated as a literal). `lastmod` is the git-modified date set above.
    items: {
      lastmod: "=lastmod",
      priority: "=priority",
    },
  }));
}

// Checks
// site.use(
//   seo({
//     output: "./_seo_report_en.json",
//     ignore: ["/admin/", "/assets/", "/404.html"],
//     lengthUnit: "character",
//     lengthLocale: "en",
//     ignoreAllButLocale: "en",
//     thresholdMetaDescriptionLength: 170,
//     thresholdContentMinimum: 3500,
//     thresholdContentMaximum: 20000,
//     thresholdLength: 80,
//     thresholdLengthPercentage: 0.7,
//     thresholdLengthForCWCheck: 35,
//     thresholdCommonWordsPercent: 45,
//     logOperations: false,
//   }),
// );
// import { japaneseCommonWords } from "https://raw.githubusercontent.com/timthepost/cushytext/refs/heads/main/src/_plugins/seo/japanese_common_words.js";
// site.use(
//   seo({
//     output: "./_seo_report_ja.json",
//     ignore: ["/admin/", "/assets/", "/404.html"],
//     lengthUnit: "character",
//     lengthLocale: "ja",
//     ignoreAllButLocale: "ja",
//     thresholdMetaDescriptionLength: 170,
//     thresholdContentMinimum: 3500,
//     thresholdContentMaximum: 20000,
//     thresholdLength: 80,
//     thresholdLengthPercentage: 0.7,
//     thresholdLengthForCWCheck: 35,
//     thresholdCommonWordsPercent: 45,
//     logOperations: false,
//     userCommonWordSet: japaneseCommonWords,
//     commonWordPercentageCallback: function (input: string): number {
//       return (0.99);
//     },
//   }),
// );

// Optimize HTML
const isDev = Deno.args.includes("-s");
if (!isDev) {
  site.use(minify_html({
    extensions: [".html"],
    options: {
      keep_spaces_between_attributes: true,
      do_not_minify_doctype: true,
      keep_closing_tags: true,
      keep_html_and_head_opening_tags: true,
    },
  }));
  site.use(brotli());
}

site.add([".css"]);
site.add([".svg"]);
site.add("fonts");
site.add([".js", ".ts"]); // Add the files to bundle
site.add("manifest.json");
site.add("uploads");
site.add("assets");
site.add("f36d0f5824b04fae955f338128bac96e.txt"); // indexnow
// The Content-Signal / AI-bot policy, mirrored from esolia-2025. Lume's
// sitemap plugin appends the Sitemap: line to whatever this file contains.
site.add("robots.txt");
// _headers (Cloudflare Workers Static Assets headers config; 404 handled via
// not_found_handling in wrangler.jsonc) is NOT copied verbatim: the CSP
// processor at the end of this file generates it from src/_headers so the
// script hashes match what was actually built.
// Mastodon comment system
// site.add(
//   "https://cdn.jsdelivr.net/npm/@oom/mastodon-comments@0.3.2/src/comments.js",
//   "/js/comments.js",
// );
// site.mergeKey("extra_head", "stringArray");

site.ignore("*.DS_Store");
site.ignore("keep-archive");

site.preprocess([".md"], (pages) => {
  const now = new Date();
  for (const page of pages) {
    page.data.excerpt ??= (page.data.content as string).split(
      /<!--\s*more\s*-->/i,
    )[0];
    const elapsedDays = now.getTime() - page.data.date.getTime();
    // save the elapsedDays variable:
    page.data.elapseddays = elapsedDays / (1000 * 3600 * 24);

    // One spelling per byline, whatever the front matter says: the byline is
    // the author page's key, so "SK&Shiori" or a trailing space would mint a
    // second author page. The CMS writes it normalized too; this covers
    // hand edits. See scripts/byline.ts.
    if (typeof page.data.author === "string") {
      page.data.author = normalizeByline(page.data.author);
    }

    // A post cannot be modified before it was published. The CMS stamps
    // `last_modified` on every save, so a post scheduled weeks ahead carries
    // a "modified" date earlier than its publication date, and that reached
    // the JSON-LD dateModified, article:modified_time and the feeds' updated,
    // which search engines read as unreliable dates. Clamped here in the
    // build only; the front matter the CMS writes is left alone.
    const modified = page.data.last_modified;
    if (modified instanceof Date && modified < page.data.date) {
      page.data.last_modified = page.data.date;
    }

    // Reading time for the twitter:data2 card label. It used to be scraped
    // from a `.reading-info` element that is no longer rendered, so every
    // post fell back to "2 min". readingInfo() runs earlier and has already
    // counted the words.
    const minutes = page.data.readingInfo?.minutes;
    if (typeof minutes === "number") {
      page.data.reading_time = page.data.lang === "ja"
        ? `${minutes} 分`
        : `${minutes} min`;
    }
  }
});

// The "hot" badge (人気 / Hot), on post lists and the post header.
//
// A post is hot when its article is among the top posts by Search Console
// clicks (data/hot-posts.json, rewritten by the blog Worker's nightly cron),
// or when an editor set `hot: true` in its front matter. Either language
// version being hot makes both hot. The rules live in scripts/hot.ts and
// worker/hot-posts.ts.
//
// The file is read once, at startup, so the CMS preview shows the list as it
// was when the CMS started.
const searchHotPosts = parseHotPostsFile(
  await Deno.readTextFile(new URL("./data/hot-posts.json", import.meta.url)),
);

// Lume calls this once per batch: every page on a full build, then again for
// pages added later (an empty batch on a full build; just the edited page in
// the CMS preview). Translations are linked across `allPages`, so a lone
// edited page still sees its other language version.
site.preprocess([".md"], (pages, allPages) => {
  const batch = pages.filter((page) => page.data.type === "post");
  if (!batch.length) return;
  const { keys, unmatched } = hotArticleKeys(
    allPages.filter((page) => page.data.type === "post").map((page) =>
      page.data
    ),
    searchHotPosts,
  );
  for (const page of batch) {
    const key = articleKey(page.data);
    page.data.hot = key !== null && keys.has(key);
  }
  for (const path of unmatched) {
    console.warn(`[hot] data/hot-posts.json lists ${path}, which is no post`);
  }
});

// Generated social cards.
//
// A post needs an `image` for its Open Graph card, feed entry, JSON-LD and the
// esolia.co.jp home grid. The team makes these by hand; when a post has none,
// or its `image` is just its `image_top` photo, one is generated here from the
// photo and title (scripts/og/card.ts). It is rebuilt every build, so changing
// the photo or title updates the card, and nothing is committed.
//
// The CMS pre-fills both image fields with placeholders, so the placeholder
// `image` counts as "no card", and a placeholder `image_top` as "no photo" (the
// post keeps the placeholder card).
//
// The wash color is chosen to differ from the posts published just before
// (scripts/og/palette.ts), reading the hand-made cards' colors from the images,
// so consecutive cards in a social feed don't all come out the same.
//
// InfoSec: reads only repo files named in post front matter, resolved inside
// the source directory; output is a PNG, no user text reaches markup.
const PLACEHOLDER_CARD = "/uploads/blog-esolia-pro-default.png";
const PLACEHOLDER_PHOTO = "/uploads/blog-esolia-pro-default-top.png";
const cardCache = new Map<string, Uint8Array>();

/** Short stable hash of what a card is built from, for cache busting. */
function cardVersion(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h.toString(36);
}
const cardColorCache = new Map<string, string>();

site.preprocess([".md"], async (pages, allPages) => {
  interface Entry {
    date: number;
    draft: boolean;
    /** A hand-made card from any language version; sets the post's color. */
    card?: string;
    /** Language versions with no card of their own, and their photos. */
    needs: { page: Page; photo: string }[];
  }
  const posts = new Map<string, Entry>();
  for (const page of pages) {
    const data = page.data;
    if (data.type !== "post" || !(data.date instanceof Date)) continue;
    const id = (data.id as string | undefined) ?? page.src.path;
    const entry = posts.get(id) ??
      { date: data.date.getTime(), draft: false, needs: [] };
    if (data.draft) entry.draft = true;
    // Decided per language version: one can have a hand-made card while its
    // translation does not.
    const image = data.image as string | undefined;
    const photo = data.image_top as string | undefined;
    if (image && image !== photo && image !== PLACEHOLDER_CARD) {
      entry.card ??= image;
    } else if (photo && photo !== PLACEHOLDER_PHOTO) {
      entry.needs.push({ page, photo });
    }
    posts.set(id, entry);
  }

  // Resolved only inside the source directory, so front matter cannot point
  // the build at arbitrary files.
  const srcRoot = site.src();
  const local = (url: string) => {
    const path = site.src(url);
    return path.startsWith(srcRoot + "/") ? path : undefined;
  };

  const order = [...posts.entries()].sort((a, b) => a[1].date - b[1].date);
  // History is counted over published posts only. Drafts are loaded in the
  // CMS and dev server but never in production, so letting them into the
  // history would give the CMS preview a different color from the live card.
  const published = order.filter(([, e]) => !e.draft);

  // Where each card-less post sits in the published sequence: its own index,
  // or for a draft, where it will land once published.
  const targets = order.flatMap(([id, e]) => {
    if (!e.needs.length) return [];
    const at = e.draft
      ? published.filter(([, p]) => p.date <= e.date).length
      : published.findIndex(([key]) => key === id);
    return [{ id, entry: e, at }];
  });
  if (!targets.length) return;

  const handMadeColor = async (card: string) => {
    const path = local(card);
    if (!path) return undefined;
    let color = cardColorCache.get(path);
    if (!color) {
      try {
        color = await cardColor(path);
        cardColorCache.set(path, color);
      } catch {
        return undefined; // Not a local image; nothing to avoid.
      }
    }
    return color;
  };

  // Colors of published posts, resolved lazily: a hand-made card is read from
  // the image, a generated one is picked from the posts before it.
  const colorAt = new Map<number, string | undefined>();
  const history = async (at: number) => {
    const colors: string[] = [];
    for (let j = Math.max(0, at - LOOKBACK); j < at; j++) {
      const color = await colorOf(j);
      if (color) colors.push(color);
    }
    return colors;
  };
  const colorOf = async (j: number): Promise<string | undefined> => {
    if (colorAt.has(j)) return colorAt.get(j);
    const [id, entry] = published[j];
    let color: string | undefined;
    if (entry.card) {
      color = await handMadeColor(entry.card);
    } else if (entry.needs.length) {
      color = pickColor(id, await history(j));
    }
    colorAt.set(j, color);
    return color;
  };

  for (const { id, entry, at } of targets) {
    // A translation of a post with a hand-made card takes that card's color,
    // so the two language versions match. A draft is not in `published`, so
    // its color is picked from the posts it will follow.
    const color = entry.card
      ? await handMadeColor(entry.card)
      : entry.draft
      ? pickColor(id, await history(at))
      : await colorOf(at);
    if (!color) continue;

    for (const { page, photo } of entry.needs) {
      const photoPath = local(photo);
      let stamp: string;
      try {
        if (!photoPath) throw new Error("outside the source directory");
        const info = await Deno.stat(photoPath);
        stamp = `${info.mtime?.getTime()}:${info.size}`;
      } catch {
        console.warn(`[og] ${id}: photo not found, ${photo}`);
        continue;
      }
      const lang = page.data.lang as string;
      const title = page.data.title as string;
      const key = [photoPath, stamp, title, lang, color].join("\n");
      let content = cardCache.get(key);
      if (!content) {
        content = await renderCard({ photoPath, title, lang, color });
        cardCache.set(key, content);
      }
      const url = `/uploads/og/${id}-${lang}.jpg`;
      allPages.push(Page.create({ url, content }));
      page.data.image = url;
      page.data.image_generated = true;
      // The card keeps its URL when regenerated, so the CMS preview box adds
      // this to it; without it a browser could keep showing an older card.
      page.data.image_version = cardVersion(key);
    }
  }
});

// Future-date gating for scheduled posts.
//
// Lume's built-in draft filter runs at load time, so it cannot act on a post's
// `date`. Instead, right before render we drop any post whose `date` is still
// in the future from the pages array. Removing it here (the same splice pattern
// Lume's own multilanguage plugin uses) keeps it out of the rendered output,
// the search index, the feeds, and the sitemap alike. The daily rebuild cron
// (see wrangler.jsonc) re-runs the build each night, so each scheduled post is
// revealed automatically once its date arrives — no manual step needed.
//
// Future-dated posts are revealed (gate disabled) in three cases:
//   1. LUME_DRAFTS is set — the local dev server and the CMS, so editors can
//      preview scheduled posts before they go live.
//   2. The build is a Cloudflare Workers preview build (WORKERS_CI_BRANCH set
//      to anything other than the production branch), so branch preview URLs
//      show scheduled posts for review. Note this only lifts the future-date
//      gate; genuine `draft: true` posts stay hidden even on preview builds.
// Production builds on the main branch keep the gate on.
//
// InfoSec: no security impact — controls only build-time content visibility.
const productionBranch = "main";
const ciBranch = Deno.env.get("WORKERS_CI_BRANCH");
const isPreviewBuild = ciBranch !== undefined && ciBranch !== productionBranch;
const lumeDrafts = (Deno.env.get("LUME_DRAFTS") ?? "").toLowerCase();
const showScheduledDrafts = lumeDrafts === "true" ||
  lumeDrafts === "1" ||
  isPreviewBuild;
// eSolia and its readers are in Japan (UTC+9). Frontmatter dates are parsed as
// UTC and displayed as their date in UTC (e.g. `2026-09-22 00:00:00` shows as
// Sep 22), so reveal a post from the start of that calendar date in JST — not
// in UTC — by shifting the threshold back 9 hours. Without this, a post dated
// Sep 22 would only un-hide at Sep 22 09:00 JST (00:00 UTC), which the 02:00 JST
// nightly rebuild misses, delaying it a full day. With the shift it goes live at
// the first rebuild on or after Sep 22 00:00 JST.
const REVEAL_TZ_OFFSET_MS = 9 * 60 * 60 * 1000;
if (!showScheduledDrafts) {
  site.addEventListener("beforeRender", ({ pages }) => {
    const now = Date.now();
    for (const page of [...pages]) {
      const date = page.data.date;
      if (
        page.data.type === "post" &&
        date instanceof Date &&
        date.getTime() - REVEAL_TZ_OFFSET_MS > now
      ) {
        pages.splice(pages.indexOf(page), 1);
      }
    }
  });
}

// Authors preview in the CMS and on branch preview builds, the same places
// scheduled posts are revealed; there the post page shows its social card
// (templates/social-card-preview.vto) so it can be checked before publishing.
site.data("cardPreview", showScheduledDrafts);

// Git dates for the sitemap's lastmod. Two `git log` calls per page, about
// 125ms, which made them most of the CMS rebuild (~11s of ~17s). The CMS skips
// the sitemap, so it skips these too.
if (!isCms) {
  site.preprocess([".html"], (pages) => {
    const newestPostDate = new Map<string, Date>();
    for (const { data } of pages) {
      if (data.type !== "post" || !(data.date instanceof Date)) continue;
      const lang = data.lang as string;
      const seen = newestPostDate.get(lang);
      if (!seen || data.date > seen) newestPostDate.set(lang, data.date);
    }
    for (const page of pages) {
      const src = page.src.entry?.src;
      if (src) {
        // Listing pages set lastmod to their newest post's date in the
        // generators; for them the git date is the generator script's last
        // edit, which says nothing about the page's content.
        page.data.lastmod ??= getGitDate("modified", src);
        page.data.created = getGitDate("created", src);
      }
      // The blog home lists the newest posts, so it changes when one is
      // published, not when index.vto is edited.
      // (Read from `pages`: site.search finds no posts at this stage.)
      if (page.data.id === "home") {
        const newest = newestPostDate.get(page.data.lang as string);
        if (newest) page.data.lastmod = newest;
      }
      // A scheduled post is committed before it goes live, so its git date
      // can precede its publication date; it cannot have changed before then.
      const { date, lastmod } = page.data;
      if (
        page.data.type === "post" && date instanceof Date &&
        (!(lastmod instanceof Date) || lastmod < date)
      ) {
        page.data.lastmod = date;
      }
    }
  });
}

// Wrap post tables in a keyboard-focusable horizontal scroll container with
// CSS scroll-shadow cues (`table-scroll-wrap`) so wide shortcut/comparison
// tables scroll smoothly on narrow phones without overflowing the viewport.
site.process([".html"], (pages) => {
  for (const page of pages) {
    const doc = page.document;
    if (!doc) continue;
    const tables = doc.querySelectorAll("[data-mdx-content] table");
    for (const table of tables) {
      const parent = table.parentElement;
      if (!parent || parent.classList.contains("overflow-x-auto")) continue;
      const wrapper = doc.createElement("div");
      wrapper.setAttribute(
        "class",
        "table-scroll-wrap overflow-x-auto my-6",
      );
      wrapper.setAttribute("tabindex", "0");
      parent.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }
  }
});

// pass the base url
site.process([".html"], externalLinksIcon(site.options.location.href));
if (!isCms) {
  site.process([".html"], deferPagefind());
  // Pagefind's pagefind-ui.js is shipped as an ES module (it imports a shared
  // ../chunk-*.js and sets window.PagefindUI). Lume's pagefind plugin injects it
  // as a classic <script>, so the browser throws "Cannot use import statement
  // outside a module" and PagefindUI never defines — breaking site search. Load
  // it as a module; the init runs on DOMContentLoaded, which fires after the
  // deferred module executes, so window.PagefindUI is ready in time.
  site.process([".html"], (pages) => {
    for (const page of pages) {
      const script = page.document?.querySelector(
        `script[src="${site.url("/pagefind/pagefind-ui.js")}"]`,
      );
      if (script) script.setAttribute("type", "module");
    }
  });
}

// site.filter("tdate", (value: string | undefined, locale: string, timezone: string) => {
//   if (!value) {
//     return;
//   }
//   const recdZonedDateTime = Temporal.ZonedDateTime.from(value);
//   const formatArgs = [
//     [locale],
//     {
//       year: "numeric",
//       month: "long",
//       day: "numeric",
//       timeZone: timezone
//     }
//   ];
//   return new Intl.DateTimeFormat(...formatArgs).format(recdZonedDateTime.epochMilliseconds);
// });

// site.filter("tdate0", (value: string | undefined, locale: string, timezone: string) => {
//   if (!value) {
//     return;
//   }
//   const recdZonedDateTime = Temporal.ZonedDateTime.from(value).withTimeZone(timezone);
//   const formatArgs = [
//     locale,
//     {
//       year: "numeric",
//       month: "long",
//       day: "numeric",
//       timeZone: timezone
//     }
//   ];
//   return new Intl.DateTimeFormat(...formatArgs).format(recdZonedDateTime.toInstant().epochMilliseconds);
// });

// site.filter("tdate", (value: string | undefined, locale: string, timezone: string) => {
//   if (!value) {
//     return;
//   }
//   try {
//     console.log("DATE VALUE: " + value);

//     let instant;
//     if (typeof value === "string" && value.includes("GMT")) {
//       // Manually parse custom date format
//       const dateParts = value.split(" ");
//       const day = dateParts[2];
//       const month = dateParts[1];
//       const year = dateParts[3];
//       const time = dateParts[4];
//       const isoString = `${year}-${month}-${day}T${time}.000Z`;
//       instant = Temporal.Instant.from(isoString);
//     } else {
//       // Parse ISO 8601 date format
//       instant = Temporal.Instant.from(value);
//     }

//     const recdZonedDateTime = instant.toZonedDateTimeISO(timezone);
//     const formatArgs = [
//       locale,
//       {
//         year: "numeric",
//         month: "long",
//         day: "numeric",
//         timeZone: timezone
//       }
//     ];
//     return new Intl.DateTimeFormat(...formatArgs).format(recdZonedDateTime.epochMilliseconds);
//   } catch (error) {
//     console.error("Invalid time value:", error);
//     return "Invalid date";
//   }
// });

// Percent-encode "@" in this site's image URLs.
//
// picture() names the 2x variants "…-384w@2.avif". Cloudflare's static assets
// serve such a path only by 307-redirecting it to "%40", so every card image
// cost an extra round trip: 12 on the blog home, the LCP image among them.
// Only root-relative or same-origin URLs are touched; an "@" elsewhere (an
// Unsplash profile, a social handle) is someone else's URL.
const SITE_ORIGIN = site.options.location.origin;
function encodeAtInUrls(value: string): string {
  return value.replace(
    /(^|[\s,])((?:\/|https?:\/\/)[^\s,]*)/g,
    (match, lead: string, url: string) =>
      url.startsWith("/") || url.startsWith(`${SITE_ORIGIN}/`)
        ? lead + url.replaceAll("@", "%40")
        : match,
  );
}
site.process([".html"], (pages) => {
  for (const page of pages) {
    const els = page.document?.querySelectorAll("img, source") ?? [];
    for (const el of els) {
      for (const attr of ["src", "srcset"]) {
        const value = el.getAttribute(attr);
        if (value?.includes("@")) el.setAttribute(attr, encodeAtInUrls(value));
      }
    }
  }
});

// Content-Security-Policy: hash the inline scripts instead of allowing them.
//
// The site ships a handful of executable inline scripts (the theme init in
// <head>, the Pagefind UI init, and the newsletter time-trap) and no inline
// event handlers. Hashing them lets script-src drop 'unsafe-inline', so
// injected markup cannot execute.
//
// The hashes are computed here, from the final HTML, rather than written into
// src/_headers by hand: editing any of these scripts would otherwise silently break
// it in production, where a CSP failure is invisible until someone notices
// search or the signup form has stopped working.
//
// JSON-LD blocks are left alone: script-src is not enforced against
// application/ld+json (verified in Chrome — no violation is raised), so the
// several hundred of them need no hashes.
//
// Registered last on purpose: processors run in registration order, so by now
// the HTML is final, including the Pagefind script that deferPagefind() adds
// and anything the minifier rewrote.
//
// Cloudflare's JavaScript Detections script, injected at the edge, cannot be
// hashed because it changes per request. Under esolia.co.jp/blog the
// esolia-2025 forwarder (src/lib/server/blog-proxy.ts) adds a per-request
// nonce to this script-src, which Cloudflare stamps onto its injected script.
// So keep script-src in _headers: without it there is nothing to extend.
//
// InfoSec: removes 'unsafe-inline' from script-src. 'wasm-unsafe-eval' stays
// for Pagefind's WebAssembly. 'unsafe-eval' went with Alpine in deea3ce.
const CSP_TOKEN = "__SCRIPT_HASHES__";

async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  let binary = "";
  for (const byte of new Uint8Array(digest)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/** True for a <script> the browser will execute (or enforce script-src on, such as speculationrules). */
function isExecutable(script: Element): boolean {
  const type = script.getAttribute("type")?.trim().toLowerCase();
  return !type || type === "module" || type === "text/javascript" ||
    type === "application/javascript" || type === "speculationrules";
}

site.process(async (pages, allPages) => {
  const hashes = new Set<string>();
  for (const page of pages) {
    if (!page.outputPath.endsWith(".html")) continue;
    for (const script of page.document.querySelectorAll("script")) {
      const element = script as unknown as Element;
      if (element.getAttribute("src") || !isExecutable(element)) continue;
      const code = element.textContent ?? "";
      if (!code.trim()) continue;
      hashes.add(`'sha256-${await sha256Base64(code)}'`);
    }
  }

  const template = await Deno.readTextFile(site.src("_headers"));
  if (!template.includes(CSP_TOKEN)) {
    throw new Error(
      `src/_headers no longer contains ${CSP_TOKEN}; the CSP would ship without the inline-script hashes`,
    );
  }
  const content = template.replaceAll(
    CSP_TOKEN,
    [...hashes].sort().join(" ") || "'none'",
  );
  allPages.push(Page.create({ url: "/_headers", content }));
  console.log(
    `[csp] _headers written with ${hashes.size} inline-script hash(es)`,
  );
});

export default site;
