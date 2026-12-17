// Fathom analytics for the blog.
//
// The blog reports to the esolia.co.jp Fathom site (RQJNOLGM), the same site
// as the rest of esolia.co.jp, since the blog is served from esolia.co.jp/blog.
// One site means a reader who goes from a post to the main site counts once,
// and the path from a post to the info-request form is visible. Blog-only
// figures come from a page filter on /blog/: Fathom's page filter also filters
// events. The blog's earlier data stays in its old site (OIXGEUHR). #526
//
// Event names deliberately match esolia-2025's src/lib/analytics.ts
// ("Scroll: 50", "Language Toggle: en-to-ja", "Outbound: <url>" …), so blog
// and main-site counts add up under one name. Fathom names are permanent once
// fired, so do not rename them casually.
//
// Privacy: names never carry user input. Site Search records that a search
// happened, never what was typed, because a query can contain personal data.

import { loadVendorScript } from "hibana/utils/dom_utils.ts";

const SITE_ID = "RQJNOLGM";

// Only the production host reports. Local builds, the CMS preview and Workers
// preview builds used to send pageviews too (127.0.0.1 showed up as a domain
// in the old site), which would now pollute the main site's numbers.
const PRODUCTION_HOST = "esolia.co.jp";
const enabled = globalThis.location?.hostname === PRODUCTION_HOST;

// Events fired before the deferred Fathom script has loaded (the newsletter
// result is read on page load, for one) wait here and are sent once it has.
const queue = [];

/** @param {string} name */
function send(name) {
  try {
    globalThis.fathom.trackEvent(name);
  } catch (error) {
    // Analytics must never break the page.
    console.debug("analytics error:", error);
  }
}

/** @param {string} name */
export function track(name) {
  if (!enabled) {
    console.debug(`[analytics] ${name}`);
    return;
  }
  if (globalThis.fathom) send(name);
  else queue.push(name);
}

/** @param {EventTarget | null} target @param {string} selector */
const closest = (target, selector) =>
  target instanceof Element ? target.closest(selector) : null;

/** @param {HTMLAnchorElement} anchor */
function classifyLink(anchor) {
  let url;
  try {
    url = new URL(anchor.href, globalThis.location.href);
  } catch {
    return;
  }

  // Share buttons are links out, but they are shares, not outbound visits.
  const share = closest(anchor, "[data-share]");
  if (share) {
    track(`Share: ${share.getAttribute("data-share")}`);
    return;
  }

  // Listing pages tag each post link with its id.
  if (anchor.matches(".data-fatrigger")) {
    track(`Post Link Click: ${anchor.getAttribute("data-faid")}`);
  }

  // The language switch is a link carrying hreflang; the cookie for it is
  // written in main.js.
  const toLang = anchor.getAttribute("hreflang");
  if ((toLang === "ja" || toLang === "en") && anchor.hasAttribute("lang")) {
    const fromLang = document.documentElement.lang?.startsWith("ja")
      ? "ja"
      : "en";
    track(`Language Toggle: ${fromLang}-to-${toLang}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // esolia.co.jp is this site, whichever host the page is served from, so a
  // link to the main site is internal even on a preview or local build.
  const internal = url.hostname === globalThis.location.hostname ||
    url.hostname === PRODUCTION_HOST;
  if (!internal) {
    // Origin and path only, as the main site does: no query strings.
    track(`Outbound: ${url.origin}${url.pathname}`);
  } else if (/^\/(en\/)?about\/info-request\/?$/.test(url.pathname)) {
    // The main site's form; it records "Form Submit: Info Request" itself.
    track("CTA: Contact");
  } else if (
    closest(anchor, "#post") &&
    /^\/(en\/)?(services|solutions|topics)\//.test(url.pathname)
  ) {
    // A post sending a reader to one of the main site's business pages.
    track(`Service Link: ${url.pathname}`);
  }
}

function initClicks() {
  document.addEventListener("click", (event) => {
    const anchor = closest(event.target, "a[href]");
    if (anchor) {
      // Pagefind result links are reported as search clicks only.
      if (closest(anchor, "#searchModal")) {
        track("Search Result Click");
        return;
      }
      classifyLink(/** @type {HTMLAnchorElement} */ (anchor));
      return;
    }

    // The TOC is a <details>: count opening it, not closing it. On phones it
    // starts closed, on wider screens open, so only a deliberate tap counts.
    const summary = closest(event.target, "#toc-details > summary");
    if (summary && !summary.parentElement?.hasAttribute("open")) {
      track("TOC Expand");
    }
  });
}

// "Site Search" once per opening of the search dialog, when the reader first
// types. The main site sent it on every debounced keystroke, which counted
// one search many times.
function initSearch() {
  const modal = document.getElementById("searchModal");
  if (!modal) return;
  let counted = false;
  modal.addEventListener("input", (event) => {
    if (counted) return;
    if (!closest(event.target, ".pagefind-ui__search-input")) return;
    counted = true;
    track("Site Search");
  });
  // Reset when the dialog closes, so the next opening counts again.
  new MutationObserver(() => {
    if (modal.getAttribute("aria-hidden") === "true") counted = false;
  }).observe(modal, { attributes: true, attributeFilter: ["aria-hidden"] });
}

// Scroll depth at 50% and 90%, once each per page, as on the main site.
function initScrollDepth() {
  const thresholds = [50, 90];
  const fired = new Set();
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const height = document.documentElement.scrollHeight -
        globalThis.innerHeight;
      if (height <= 0) return;
      const percent = (globalThis.scrollY / height) * 100;
      for (const threshold of thresholds) {
        if (percent >= threshold && !fired.has(threshold)) {
          fired.add(threshold);
          track(`Scroll: ${threshold}`);
        }
      }
      if (fired.size === thresholds.length) {
        globalThis.removeEventListener("scroll", onScroll);
      }
    });
  };
  globalThis.addEventListener("scroll", onScroll, { passive: true });
}

// The newsletter form posts to the Worker, which redirects back with
// ?newsletter=pending (accepted, awaiting the confirmation email),
// =exists or =error. Read that once on load.
function initNewsletterResult() {
  const state = new URLSearchParams(globalThis.location.search).get(
    "newsletter",
  );
  if (state === "pending") track("Form Submit: Newsletter");
  else if (state === "exists") track("Newsletter: Already Subscribed");
  else if (state === "error") track("Form Error: Newsletter");
}

export function initAnalytics() {
  if (enabled) {
    loadVendorScript("https://cdn.usefathom.com/script.js", {
      "data-site": SITE_ID,
      "defer": "",
    }, () => {
      for (const name of queue.splice(0)) send(name);
    });
  }
  initClicks();
  initSearch();
  initScrollDepth();
  initNewsletterResult();
}
