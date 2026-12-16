import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { OverlayWindow } from "./components/OverlayWindow";
import { ZoneEditorWindow } from "./components/ZoneEditorWindow";
import { SettingsWindow } from "./components/SettingsWindow";

export default function App() {
  const label = getCurrentWebviewWindow().label;

  if (label === "overlay") {
    return <OverlayWindow />;
  }
  if (label === "zone-editor") {
    return <ZoneEditorWindow />;
  }
  return <SettingsWindow />;
}
