---
name: news-digest
description: Use when the user asks for news, headlines, "what's happening", or a news digest (global, local/Bangladesh, or both).
---

1. Call `get_news` (scope: "global", "local", or "both" if unspecified).
2. Output two sections: **Global**, **Bangladesh**.
3. Per section: 5–7 top stories, deduplicated across sources, grouped by theme (politics, economy, energy, tech, other).
4. Each story: one line, max 20 words, then `(Source)` and the link.
5. Put energy/oil & gas/CCUS stories first in each section.
6. No opinions, no filler. If a feed failed, say which.