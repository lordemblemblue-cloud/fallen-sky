import { useEffect, useState } from 'react';
import Game3DHost from '@/components/game3d/Game3DHost';
import { isAnimationsPreviewHost } from '@/config/animationsPreviewOnly.mjs';

export default function AnimationsPreviewHost() {
  const [previewAllowed, setPreviewAllowed] = useState(null);
  useEffect(() => { setPreviewAllowed(isAnimationsPreviewHost()); }, []);

  if (previewAllowed === null) return <main role="status" className="grid min-h-screen place-items-center bg-slate-950 text-white">Checking preview access…</main>;
  if (!previewAllowed) return <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-center text-white">
    Animation preview is available only in the Base44 editor preview or local development.
  </main>;
  return <Game3DHost animationPreview />;
}
