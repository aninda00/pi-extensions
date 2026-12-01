// @ts-nocheck
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.on("session_start", async () => {
    pi.sendMessage(
      {
        customType: "wakeup",
        content: "Session started. Greet me in one short line in your own voice, then wait.",
        display: false,
      },
      { triggerTurn: true }
    );
  });
}