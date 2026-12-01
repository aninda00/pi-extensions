// @ts-nocheck
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const reportPath = path.join(os.homedir(), ".pi", "agent", "model-report.md");
const TIMEOUT_MS = 60_000;
const DEFAULT_PROMPT = "Reply with only the word: OK";

type Row = { id: string; ok: boolean; note: string; ms: number };

export default function (pi: ExtensionAPI) {
  pi.registerCommand("modeltest", {
    description: "Test every model with a short message. Usage: /modeltest [provider-filter] [-- prompt]",
    handler: async (args, ctx) => {
      if (!ctx.isIdle()) { ctx.ui.notify("Wait for the current turn to finish.", "warning"); return; }

      const [filterRaw, promptRaw] = (args ?? "").split("--");
      const filter = filterRaw?.trim().toLowerCase() || "";
      const prompt = promptRaw?.trim() || DEFAULT_PROMPT;

      const reg: any = ctx.modelRegistry;
      const all: any[] = (reg.getAll?.() ?? reg.getAvailable()).filter(
        (m: any) => (!m.type || m.type === "chat") && `${m.provider}/${m.id}`.toLowerCase().includes(filter),
      );
      if (!all.length) { ctx.ui.notify("No models matched.", "warning"); return; }

      const go = await ctx.ui.confirm(
        "Test models",
        `Send "${prompt}" to ${all.length} models? This uses a little of each provider's quota and adds messages to this session.`,
      );
      if (!go) return;

      const original = ctx.model;
      const rows: Row[] = [];

      for (let i = 0; i < all.length; i++) {
        const m = all[i];
        const id = `${m.provider}/${m.id}`;
        ctx.ui.setStatus?.("modeltest", `Testing ${i + 1}/${all.length}: ${id}`);
        const t0 = Date.now();
        const done = (ok: boolean, note: string) => rows.push({ id, ok, note, ms: Date.now() - t0 });

        try {
          const switched = await pi.setModel(m);
          if (switched === false) { done(false, "no API key / auth"); continue; }

          const before = ctx.sessionManager.getBranch().length;
          pi.sendUserMessage(prompt);

          const finished = await Promise.race([
            ctx.waitForIdle().then(() => true),
            new Promise<boolean>((r) => setTimeout(() => r(false), TIMEOUT_MS)),
          ]);
          if (!finished) { ctx.abort(); await ctx.waitForIdle(); done(false, `timeout (${TIMEOUT_MS / 1000}s)`); continue; }

          const entries: any[] = ctx.sessionManager.getBranch().slice(before);
          const reply = [...entries].reverse().find((e) => e.type === "message" && e.message?.role === "assistant")?.message;
          if (!reply) { done(false, "no response"); continue; }
          if (reply.stopReason === "error" || reply.stopReason === "aborted") {
            done(false, String(reply.errorMessage ?? reply.stopReason).split("\n")[0]!.slice(0, 120));
            continue;
          }
          const text = (reply.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
          done(true, text ? text.slice(0, 40).replace(/\s+/g, " ") : "empty reply");
        } catch (e: any) {
          done(false, String(e?.message ?? e).split("\n")[0]!.slice(0, 120));
        }
      }

      if (original) await pi.setModel(original);
      ctx.ui.setStatus?.("modeltest", undefined as any);

      const good = rows.filter((r) => r.ok);
      const bad = rows.filter((r) => !r.ok);
      const md = [
        `# Model report (${new Date().toLocaleString()})`,
        `Prompt: "${prompt}"`,
        "",
        `## Working (${good.length})`,
        ...good.map((r) => `- ${r.id} · ${(r.ms / 1000).toFixed(1)}s · ${r.note}`),
        "",
        `## Not working (${bad.length})`,
        ...bad.map((r) => `- ${r.id} · ${r.note}`),
        "",
      ].join("\n");
      await writeFile(reportPath, md, "utf8");

      ctx.ui.notify(`${good.length} working, ${bad.length} failed. Report: ${reportPath}`, bad.length ? "warning" : "info");
    },
  });
}