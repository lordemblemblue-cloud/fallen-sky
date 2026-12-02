import { createFileRoute } from "@tanstack/react-router";
import FallenSkyWorldEditorLab from "@/components/game3d/worlds/fallenSkyAssets/FallenSkyWorldEditorLab";

export const Route = createFileRoute("/fallen-sky-modular-world-editor")({
  ssr: false,
  head: () => ({ meta: [{ title: "Fallen Sky · Modular World Editor" }] }),
  component: EditorOnlyRoute,
});

function EditorOnlyRoute() {
  if (!import.meta.env.DEV) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <p role="status" className="max-w-md rounded-lg border border-border bg-card p-5 text-center text-sm text-muted-foreground">
          The Fallen Sky terrain authoring editor is available only in development builds.
        </p>
      </main>
    );
  }
  return <FallenSkyWorldEditorLab />;
}
