import { assertEquals } from "jsr:@std/assert@1";
import { parse } from "jsr:@std/yaml@1";

// Title and meta description lengths, from the eSolia SEO checklist
// (sveltekit-seo-checklist, "Meta Tags: Title and Description"):
//
//   Title        EN 10–70 chars    JA 2–40 chars   (Google shows ~60 EN / ~32 JA)
//   Description  EN 50–160 chars   JA 20–160 chars (both engines cap at ~160)
//
// Published posts only. Drafts are still being written and their titles are
// usually rewritten in review; checking them here would fail CI on work in
// progress. The check bites when a post goes live, including a publish from
// the CMS, whose commits land on main and run this suite. #522
const LIMITS = {
  en: { title: [10, 70], description: [50, 160] },
  ja: { title: [2, 40], description: [20, 160] },
} as const;

type Post = {
  lang?: string;
  draft?: boolean;
  title?: string;
  description?: string;
};

Deno.test("published post titles and descriptions fit search limits", async () => {
  const bad: string[] = [];
  for await (const entry of Deno.readDir("src/posts")) {
    if (!entry.name.endsWith(".md")) continue;
    const text = await Deno.readTextFile(`src/posts/${entry.name}`);
    const fm = text.match(/^---\n([\s\S]*?)\n---/)?.[1];
    if (!fm) continue;
    const data = parse(fm) as Post;
    if (data.draft) continue;
    if (data.lang !== "en" && data.lang !== "ja") continue;
    const limits = LIMITS[data.lang];
    for (const field of ["title", "description"] as const) {
      const value = (data[field] ?? "").trim();
      const length = [...value].length; // code points, so JA counts per character
      const [min, max] = limits[field];
      if (length < min || length > max) {
        bad.push(`${entry.name}: ${field} is ${length} chars (${min}–${max})`);
      }
    }
  }
  assertEquals(bad, [], "Fix these lengths:\n" + bad.join("\n"));
});
