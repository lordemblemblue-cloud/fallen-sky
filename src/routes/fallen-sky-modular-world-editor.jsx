import { createFileRoute } from "@tanstack/react-router";
import FallenSkyWorldEditorLab from "@/components/game3d/worlds/fallenSkyAssets/FallenSkyWorldEditorLab";

export const Route = createFileRoute("/fallen-sky-modular-world-editor")({
  ssr: false,
  head: () => ({ meta: [{ title: "Fallen Sky · Modular World Editor" }] }),
  component: FallenSkyWorldEditorLab,
});
