// @ts-nocheck
import { Type } from "@sinclair/typebox";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

const RULES = `Output two sections: Global, Bangladesh. Per section: 5-7 top stories, deduplicated across sources, grouped by theme (politics, economy, energy, tech, other). Each story: one line, max 20 words, then (Source) and the link. Put energy/oil & gas/CCUS stories first. No opinions, no filler. If a feed failed, say which.`;

const FEEDS: Record<string, [string, string][]> = {
  global: [
    ["BBC", "https://feeds.bbci.co.uk/news/world/rss.xml"],
    ["Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"],
    ["NPR", "https://feeds.npr.org/1004/rss.xml"],
  ],
  local: [
    ["Daily Star", "https://www.thedailystar.net/frontpage/rss.xml"],
    ["Dhaka Tribune", "https://www.dhakatribune.com/feed"],
    ["Prothom Alo", "https://en.prothomalo.com/feed"],
  ],
};

const clean = (s = "") =>
  s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "")
   .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
   .replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

const tag = (x: string, t: string) =>
  clean(x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1]);

async function grab(name: string, url: string, n: number) {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    const xml = await r.text();
    return [...xml.matchAll(/<item[\s\S]*?<\/item>/g)].slice(0, n).map((m) => ({
      src: name,
      title: tag(m[0], "title"),
      link: tag(m[0], "link"),
      date: tag(m[0], "pubDate"),
      desc: tag(m[0], "description").slice(0, 160),
    }));
  } catch {
    return [];
  }
}

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "get_news",
    label: "Get News",
    description: "Fetch latest headlines from free RSS feeds. scope: global, local (Bangladesh), or both. " + RULES,
    parameters: Type.Object({
      scope: Type.Union([Type.Literal("global"), Type.Literal("local"), Type.Literal("both")]),
      per_feed: Type.Optional(Type.Number({ description: "Items per feed, default 5" })),
    }),
    async execute(_id, params: any) {
      const n = params.per_feed ?? 5;
      const scopes = params.scope === "both" ? ["global", "local"] : [params.scope];
      let out = "";
      for (const s of scopes) {
        const res = (await Promise.all(FEEDS[s].map(([a, b]) => grab(a, b, n)))).flat();
        const seen = new Set<string>();
        const uniq = res.filter((i) => i.title && !seen.has(i.title) && seen.add(i.title));
        out += `## ${s.toUpperCase()}\n` +
          uniq.map((i) => `- [${i.src}] ${i.title} | ${i.desc} | ${i.link} | ${i.date}`).join("\n") + "\n\n";
      }
      return { content: [{ type: "text", text: out || "No feeds reachable." }], details: {} };
    },
  });

  pi.registerCommand("news", {
    description: "Top global + local news digest",
    handler: async (args: string) => {
      pi.sendUserMessage(`Give me the news digest. ${args || "both"}. ${RULES}`);
    },
  });
}