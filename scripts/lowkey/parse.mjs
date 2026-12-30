const SITE = "https://lowkey.so";

export function decodeEntities(value) {
  return String(value ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) =>
      String.fromCharCode(parseInt(n, 16)),
    );
}

export function stripTags(html) {
  return decodeEntities(
    String(html ?? "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<!--.*?-->/g, "")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function parseCompactNumber(raw) {
  const text = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/,/g, "");
  if (!text) return null;
  const match = text.match(/^([\d.]+)\s*([kmb])?$/);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  const unit = match[2];
  if (unit === "k") return Math.round(n * 1_000);
  if (unit === "m") return Math.round(n * 1_000_000);
  if (unit === "b") return Math.round(n * 1_000_000_000);
  return Math.round(n);
}

export function formatCompact(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2).replace(/\.0+$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "")}k`;
  return String(n);
}

export function secondsToClock(total) {
  const s = Math.max(0, Math.round(Number(total) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function clockToSeconds(clock) {
  const text = String(clock ?? "")
    .trim()
    .toLowerCase()
    .replace(/↗/g, "")
    .trim();
  if (!text) return null;
  const secondsOnly = text.match(/^(\d+(?:\.\d+)?)\s*s$/);
  if (secondsOnly) return Number(secondsOnly[1]);
  const parts = text.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export function parseIsoDuration(value) {
  const match = String(value ?? "").match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  return (
    Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
  );
}

export function playbackIdFromUrl(url) {
  const match = String(url ?? "").match(
    /(?:stream\.mux\.com|image\.mux\.com)\/([A-Za-z0-9]+)/,
  );
  return match?.[1] ?? null;
}

export function lowkeyPath(companySlug, slug) {
  return `/${companySlug}/${slug}`;
}

export function lowkeyUrl(companySlug, slug) {
  return `${SITE}${lowkeyPath(companySlug, slug)}`;
}

export function muxStillUrl(playbackId, time = 5, width = 960) {
  return `https://image.mux.com/${playbackId}/thumbnail.webp?time=${time}&width=${width}`;
}

function xmlText(block, tag) {
  const match = String(block).match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? decodeEntities(match[1].trim()) : null;
}

export function parseSitemap(xml) {
  const pages = [];
  const videos = [];
  const urlBlocks = String(xml).match(/<url>[\s\S]*?<\/url>/g) ?? [];
  for (const block of urlBlocks) {
    const loc = xmlText(block, "loc");
    if (!loc) continue;
    pages.push(loc);
    if (!block.includes("<video:video>")) continue;
    const path = loc.replace(SITE, "");
    const parts = path.split("/").filter(Boolean);
    if (parts.length !== 2) continue;
    videos.push({
      companySlug: parts[0],
      slug: parts[1],
      path,
      url: loc,
      title: xmlText(block, "video:title"),
      description: xmlText(block, "video:description"),
      thumbnailUrl: xmlText(block, "video:thumbnail_loc"),
      videoUrl: xmlText(block, "video:content_loc"),
      durationSec: Number(xmlText(block, "video:duration")) || null,
      publishedDate: xmlText(block, "video:publication_date"),
      playbackId: playbackIdFromUrl(
        xmlText(block, "video:content_loc") || xmlText(block, "video:thumbnail_loc"),
      ),
    });
  }
  return { pages, videos };
}

export function parseHomepageCards(html) {
  const cards = [];
  const re =
    /<a class="text-xs text-muted shrink-0 hover:text-foreground transition-colors" href="\/([^"]+)">([^<]*)<\/a><a href="\/([^"]+)" class="text-xs text-foreground truncate hover:underline">([^<]*)<\/a>[\s\S]*?<svg viewBox="0 0 24 24"[\s\S]*?<\/svg>([^<]+)<\/span>[\s\S]*?<svg viewBox="0 0 24 24"[\s\S]*?<\/svg>([^<]+)<\/span>/g;
  let match;
  while ((match = re.exec(html))) {
    const path = `/${match[3]}`;
    const [companySlug, slug] = match[3].split("/");
    cards.push({
      companySlug,
      slug,
      path,
      url: `${SITE}${path}`,
      company: decodeEntities(match[2].trim()),
      title: decodeEntities(match[4].trim()),
      views: parseCompactNumber(match[5]),
      likes: parseCompactNumber(match[6]),
      viewsLabel: match[5].trim(),
      likesLabel: match[6].trim(),
    });
  }
  return cards;
}

export function parseExampleTags(html) {
  return [...new Set([...html.matchAll(/href="(\/examples\/[a-z0-9-]+)"/g)].map((m) => m[1].slice("/examples/".length)))];
}

export function parseTaggedVideos(html, tag) {
  const videos = [];
  const seen = new Set();
  const re = /href="\/([a-z0-9.-]+)\/([a-z0-9.-]+)(?:\?t=\d+)?"/g;
  let match;
  while ((match = re.exec(html))) {
    const companySlug = match[1];
    const slug = match[2];
    if (["examples", "guides"].includes(companySlug)) continue;
    const key = `${companySlug}/${slug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    videos.push({ companySlug, slug, path: `/${key}`, tag });
  }
  return videos;
}

export function parseDemoTiming(html) {
  const rows = [];
  const re =
    /<a href="\/([a-z0-9.-]+)\/([a-z0-9.-]+)\?t=(\d+)"[\s\S]*?<span class="row-span-2 font-mono text-xs sm:row-span-1">(\d+:\d+)[\s\S]*?<span>([^<]*)<\/span><span class="text-muted">([^<]*)<\/span>/g;
  let match;
  while ((match = re.exec(html))) {
    rows.push({
      companySlug: match[1],
      slug: match[2],
      path: `/${match[1]}/${match[2]}`,
      demoAtSec: Number(match[3]),
      demoAtLabel: match[4],
      title: decodeEntities(match[5].trim()),
      demoChapter: decodeEntities(match[6].trim()),
    });
  }
  return rows;
}

export function parseHooks(html) {
  const hooks = [];
  const articles = html.match(/<article>[\s\S]*?<\/article>/g) ?? [];
  for (const article of articles) {
    const href = article.match(/href="\/([a-z0-9.-]+)\/([a-z0-9.-]+)"/);
    if (!href) continue;
    const kind = stripTags(
      (article.match(/<span class="shrink-0 text-xs text-muted">([\s\S]*?)<\/span>/) || [])[1] || "",
    );
    const quote = stripTags(
      (article.match(/<p class="mt-2 text-sm leading-snug">([\s\S]*?)<\/p>/) || [])[1] || "",
    );
    const visual = stripTags(
      (article.match(/<p class="mt-1.5 text-xs leading-relaxed text-muted">([\s\S]*?)<\/p>/) || [])[1] || "",
    );
    const productLabel = stripTags(
      (article.match(/<span class="text-amber-200">Product<\/span>\s*(?:<!-- -->)?\s*([^<]+)/) || [])[1] ||
        "",
    );
    hooks.push({
      companySlug: href[1],
      slug: href[2],
      path: `/${href[1]}/${href[2]}`,
      hookKind: kind || null,
      hookQuote: quote.replace(/^“|”$/g, "").trim() || null,
      hookVisual: visual || null,
      productAtLabel: productLabel || null,
      productAtSec: clockToSeconds(productLabel),
    });
  }
  return hooks;
}

export function parseJsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const block of blocks) {
    try {
      const data = JSON.parse(block[1]);
      if (data?.["@type"] === "VideoObject") return data;
    } catch {
      // ignore malformed blocks
    }
  }
  return null;
}

export function parseVideoPage(html, fallback = {}) {
  const jsonLd = parseJsonLd(html);
  const breakdown = stripTags(
    (html.match(
      /Launch video breakdowns[\s\S]*?<p class="mt-4 text-sm leading-relaxed text-muted">([\s\S]*?)<\/p>/,
    ) || [])[1] || "",
  );
  const chaptersFromHtml = [
    ...html.matchAll(
      /<li[^>]*>[\s\S]*?<a[^>]*href="[^"]*\?t=(\d+)"[\s\S]*?<span[^>]*>(\d+:\d+)<\/span>[\s\S]*?<span[^>]*>([^<]+)<\/span>/g,
    ),
  ].map((m) => ({
    startSec: Number(m[1]),
    startLabel: m[2],
    name: decodeEntities(m[3].trim()),
  }));

  const chapters =
    jsonLd?.hasPart?.map((part, index, arr) => ({
      name: part.name,
      startSec: Number(part.startOffset) || 0,
      endSec:
        part.endOffset != null
          ? Number(part.endOffset)
          : arr[index + 1]
            ? Number(arr[index + 1].startOffset)
            : parseIsoDuration(jsonLd.duration),
      url: part.url,
    })) ??
    chaptersFromHtml.map((chapter, index, arr) => ({
      ...chapter,
      endSec: arr[index + 1]?.startSec ?? fallback.durationSec ?? null,
    }));

  const company =
    fallback.company ||
    stripTags((html.match(/<a[^>]*href="\/([^"]+)"[^>]*>([^<]+)<\/a>/) || [])[2] || "") ||
    null;
  const sourceUrl =
    (html.match(/href="(https:\/\/x\.com\/[^"]+\/status\/[^"]+)"/) || [])[1] ||
    fallback.sourceUrl ||
    null;

  return {
    title: jsonLd?.name || fallback.title || null,
    company,
    description: jsonLd?.description || fallback.description || null,
    breakdown: breakdown || null,
    durationSec: parseIsoDuration(jsonLd?.duration) || fallback.durationSec || null,
    publishedDate: jsonLd?.uploadDate || fallback.publishedDate || null,
    thumbnailUrl: jsonLd?.thumbnailUrl || fallback.thumbnailUrl || null,
    videoUrl: jsonLd?.contentUrl || fallback.videoUrl || null,
    playbackId:
      playbackIdFromUrl(jsonLd?.contentUrl || jsonLd?.thumbnailUrl) ||
      fallback.playbackId ||
      null,
    pageUrl: jsonLd?.url || fallback.url || null,
    sourceUrl,
    chapters,
  };
}

export function parseGuide(html, url) {
  const cleaned = String(html).replace(/<script[\s\S]*?<\/script>/gi, "");
  const article = (cleaned.match(/<article[\s\S]*?<\/article>/i) || [cleaned])[0];
  const title = stripTags((article.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "");
  const sections = [...article.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2|$)/g)]
    .map((m) => ({
      heading: stripTags(m[1]),
      body: stripTags(m[2]).slice(0, 1200),
    }))
    .filter((section) => section.heading && section.heading !== "Related examples");
  return { url, title, sections };
}

