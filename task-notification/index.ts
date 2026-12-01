// @ts-nocheck
import { spawn } from "node:child_process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

function powershellString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function showWindowsToast(title: string, message: string): void {
  const script = `
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$template = [Windows.UI.Notifications.ToastTemplateType]::ToastText02
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent($template)
$text = $xml.GetElementsByTagName("text")
$text.Item(0).AppendChild($xml.CreateTextNode(${powershellString(title)})) | Out-Null
$text.Item(1).AppendChild($xml.CreateTextNode(${powershellString(message)})) | Out-Null
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
$notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Pi")
$notifier.Show($toast)
`;

  const child = spawn("powershell.exe", [
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    script,
  ], {
    windowsHide: true,
    stdio: "ignore",
  });

  child.unref();
}

export default function (pi: ExtensionAPI) {
  pi.on("agent_settled", async (event, ctx) => {
    const message = event.aborted
      ? "Pi task was cancelled."
      : "Pi task completed.";

    ctx.ui.notify(message, event.aborted ? "warning" : "info");
    showWindowsToast("Pi", message);
  });
}
