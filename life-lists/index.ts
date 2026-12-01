// @ts-nocheck
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { truncateToWidth } from "@earendil-works/pi-tui";

const dataPath = path.join(os.homedir(), ".pi", "agent", "life-lists.json");
type Item = { text: string; done?: boolean };
type Data = { todos: Item[]; movies: Item[]; series: Item[] };
const empty = (): Data => ({ todos: [], movies: [], series: [] });

async function load(): Promise<Data> {
  try {
    const d = JSON.parse(await readFile(dataPath, "utf8"));
    return { todos: d.todos ?? [], movies: d.movies ?? [], series: d.series ?? [] };
  } catch { return empty(); }
}
async function save(data: Data) {
  await mkdir(path.dirname(dataPath), { recursive: true });
  await writeFile(dataPath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

const groups: { key: keyof Data; label: string; icon: string }[] = [
  { key: "todos", label: "TODOS", icon: "✦" },
  { key: "movies", label: "MOVIES", icon: "▶" },
  { key: "series", label: "SERIES", icon: "◆" },
];
const VISIBLE = 8;

export default function (pi: ExtensionAPI) {
  pi.registerCommand("lists", {
    description: "Open your todo and movie/series watchlists",
    handler: async (args, ctx) => {
      const data = await load();
      let tab = 0;
      const cursor = [0, 0, 0];
      let prefill = args?.trim() || "";

      while (true) {
        const action = await ctx.ui.custom<"add" | null>(
          (tui, theme, _keys, done) => ({
            render(width: number) {
              const inner = Math.max(10, width - 2);
              const edge = (s: string) => theme.fg("dim", s);
              const fit = (s: string, right = "") => {
                const room = inner - (right ? 2 : 0);
                const t = s.length > room ? s.slice(0, room - 1) + "…" : s;
                return t + " ".repeat(room - t.length) + (right ? right + " " : "");
              };
              const row = (s: string, paint?: (x: string) => string, right = "") =>
                edge("│") + (paint ? paint(fit(s, right)) : fit(s, right)) + edge("│");

              const g = groups[tab]!;
              const items = data[g.key];
              const doneCount = items.filter((i) => i.done).length;
              const start = Math.max(0, Math.min(cursor[tab]! - 4, items.length - VISIBLE));

              // tabs
              const segs = groups.map((x, i) => {
                const d = data[x.key];
                const label = `${x.icon} ${x.label}`;
                return i === tab
                  ? { t: `[ ${label} ${d.filter((e) => e.done).length}/${d.length} ]`, on: true }
                  : { t: ` ${label} `, on: false };
              });
              const plainLen = 1 + segs.reduce((a, s) => a + s.t.length, 0);
              const tabLine =
                edge("│") + " " +
                segs.map((s) => (s.on ? theme.fg("accent", s.t) : theme.fg("dim", s.t))).join("") +
                " ".repeat(Math.max(0, inner - plainLen)) + edge("│");

              // item rows (fixed height so the box never jumps)
              const body: string[] = [];
              if (!items.length) {
                body.push(row("", undefined));
                body.push(row("   Nothing here yet", theme.fg.bind(theme, "dim")));
                body.push(row("   Press a to add your first item", theme.fg.bind(theme, "dim")));
              } else {
                items.slice(start, start + VISIBLE).forEach((it, i) => {
                  const n = start + i;
                  const sel = n === cursor[tab];
                  const text = `${sel ? "▌" : " "} ${String(n + 1).padStart(2)}  ${it.done ? "●" : "○"}  ${it.text}`;
                  const marker = i === 0 && start > 0 ? "▲" : i === VISIBLE - 1 && start + VISIBLE < items.length ? "▼" : "";
                  const paint = sel
                    ? (x: string) => theme.fg("accent", x)
                    : it.done
                      ? (x: string) => theme.fg("dim", x)
                      : undefined;
                  body.push(row(text, paint, marker));
                });
              }
              while (body.length < VISIBLE) body.push(row(""));

              // progress bar
              const total = items.length;
              const filled = total ? Math.round((doneCount / total) * 12) : 0;
              const bar = "▰".repeat(filled) + "▱".repeat(12 - filled);
              const pct = total ? Math.round((doneCount / total) * 100) : 0;
              const progress =
                edge("│") + " " + theme.fg("accent", bar) +
                theme.fg("dim", fit(`  ${doneCount}/${total} done · ${pct}%`).slice(0, inner - 13).padEnd(inner - 13)) +
                edge("│");

              const lines = [
                edge("╭" + "─".repeat(inner) + "╮"),
                tabLine,
                edge("├" + "─".repeat(inner) + "┤"),
                ...body,
                edge("├" + "─".repeat(inner) + "┤"),
                progress,
                row(" ←→ tab   ↑↓ select   a add", (x) => theme.fg("dim", x)),
                row(" d done   x remove    q close", (x) => theme.fg("dim", x)),
                edge("╰" + "─".repeat(inner) + "╯"),
              ];
              return lines.map((l) => truncateToWidth(l, width));
            },
            invalidate() {},
            handleInput(input: string) {
              const items = data[groups[tab]!.key];
              switch (input) {
                case "q": case "\u001b": case "Escape": done(null); return;
                case "\u001b[D": case "h": tab = (tab + 2) % 3; break;
                case "\u001b[C": case "l": tab = (tab + 1) % 3; break;
                case "\u001b[A": case "k": cursor[tab] = Math.max(0, cursor[tab]! - 1); break;
                case "\u001b[B": case "j": cursor[tab] = Math.min(items.length - 1, cursor[tab]! + 1); break;
                case "a": done("add"); return;
                case "d": {
                  const it = items[cursor[tab]!];
                  if (it) { it.done = !it.done; void save(data); }
                  break;
                }
                case "x": {
                  if (items[cursor[tab]!]) {
                    items.splice(cursor[tab]!, 1);
                    cursor[tab] = Math.max(0, Math.min(cursor[tab]!, items.length - 1));
                    void save(data);
                  }
                  break;
                }
              }
              tui.requestRender();
            },
          }),
          { overlay: true, overlayOptions: { width: 48, maxHeight: 20, anchor: "center" }, blocked: { kind: "question", message: "Choose a list" } },
        );

        if (!action) return;
        const key = groups[tab]!.key;
        const text = (await ctx.ui.input(`Add to ${groups[tab]!.label.toLowerCase()}:`, prefill))?.trim();
        prefill = "";
        if (text) {
          data[key].push({ text });
          cursor[tab] = data[key].length - 1;
          await save(data);
        }
      }
    },
  });
}