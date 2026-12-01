// @ts-nocheck
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const GATED = new Set(["bash", "write", "edit"]);
const SAFE_BASH = /^\s*(ls|dir|pwd|cat|type|head|tail|echo|git\s+(status|log|diff|branch)|date|whoami)\b/;

export default function (pi: ExtensionAPI) {
  const allowed = new Set<string>(); // tools approved for this session

  pi.on("tool_call", async (event: any, ctx: any) => {
    const tool = event.toolName;
    if (!GATED.has(tool) || allowed.has(tool)) return;

    const input = event.input ?? {};
    if (tool === "bash" && SAFE_BASH.test(String(input.command ?? ""))) return;

    const detail =
      tool === "bash"
        ? String(input.command ?? "")
        : String(input.path ?? input.file_path ?? "");

    const YES = "Yes";
    const ALWAYS = `Yes, don't ask again for ${tool} this session`;
    const NO = "No";

    const choice = await ctx.ui.select(`Allow ${tool}?  ${detail}`, [YES, ALWAYS, NO]);

    if (choice === ALWAYS) {
      allowed.add(tool);
      return;
    }
    if (choice !== YES) {
      return { block: true, reason: "Denied by user" };
    }
  });
}