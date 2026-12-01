// @ts-nocheck
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { Type } from "@sinclair/typebox";
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const EXE = join(homedir(), ".pi", "agent", "obscura-x86_64-windows-stealth", "obscura.exe");

const run = (url: string, js?: string) =>
  new Promise<string>((res, rej) =>
    execFile(EXE, ["fetch", url, "--stealth", "--quiet", "--timeout", "20", ...(js ? ["--eval", js] : ["--dump", "text"])],
      { maxBuffer: 5e6 }, (e, out) => (e ? rej(e) : res(out))));

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "browse",
    label: "Browse",
    description: "Open a URL in a real headless browser (JS rendered) and return page text.",
    parameters: Type.Object({ url: Type.String() }),
    async execute(_id, p) {
      const text = (await run(p.url, "document.body.innerText")).slice(0, 12000);
      return { content: [{ type: "text", text }], details: {} };
    },
  });
  pi.registerTool({
    name: "web_search",
    label: "Web Search",
    description: "Search the web. Output starts with today's real date. Never put a year in the query unless it comes from that date. Prefer the newest results.",
    parameters: Type.Object({ query: Type.String() }),
    async execute(_id, p) {
      const url = "https://search.yahoo.com/search?p=" + encodeURIComponent(p.query);
      const text = (await run(url)).slice(0, 8000);
      return { content: [{ type: "text", text: `TODAY'S DATE: ${new Date().toDateString()}. Trust this over your memory.\n\n${text}` }], details: {} };
    },
  });
}