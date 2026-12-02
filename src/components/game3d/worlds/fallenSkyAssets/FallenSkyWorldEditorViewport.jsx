import { useFallenSkyWorldEditorScene } from "./useFallenSkyWorldEditorScene";

export default function FallenSkyWorldEditorViewport({ onReady, selectedInstanceId, sculpt }) {
  const { canvasRef, status } = useFallenSkyWorldEditorScene(onReady, selectedInstanceId, sculpt);
  return (
    <section className="relative h-[calc(100vh-4rem)] min-h-[28rem] overflow-hidden bg-background" aria-label="3D world editor viewport">
      <canvas ref={canvasRef} className={"absolute inset-0 h-full w-full touch-none " + (sculpt?.enabled ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing")} aria-label="Fallen Sky modular world preview" />
      <p className="absolute bottom-4 left-4 rounded-lg border border-border bg-card/90 px-3 py-2 text-sm text-muted-foreground" role="status">{status}</p>
    </section>
  );
}
