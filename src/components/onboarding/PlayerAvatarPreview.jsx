import { useEffect, useRef, useState } from 'react';
import { createAvatarScene } from './avatarPreviewScene';

// A preview that cannot start tries once more after this long (ms).
export const AVATAR_PREVIEW_RETRY_MS = 600;

// Small live 3D preview of an avatar. Used by the HUD portrait and by the
// equipment screen, which pass the world avatar's config plus an optional
// model override.
export default function PlayerAvatarPreview({ config, modelUrlOverride, portrait = false, orbit = true, className = '', progressionCharacterId }) {
  const mount = useRef(null);
  const scene = useRef(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!mount.current) return undefined;
    setFailed(false);
    // A viewer that cannot start (no renderer for it yet) says so here instead of taking the page it sits in down
    // with it (the Character page, owner 2026-12-07).
    try {
      scene.current = createAvatarScene(mount.current, {
        url: modelUrlOverride || null,
        config,
        portrait,
        orbit,
        progressionCharacterId,
        onError: () => setFailed(true),
      });
    } catch (error) {
      console.warn('[avatar preview] could not start:', error?.message || error);
      scene.current = null;
      setFailed(true);
      // once more a moment later: a renderer refused while another view was starting is usually free by then
      if (attempt > 0) return undefined;
      const retry = setTimeout(() => setAttempt((n) => n + 1), AVATAR_PREVIEW_RETRY_MS);
      return () => clearTimeout(retry);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
    // The model URL decides what to load; appearance updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrlOverride, portrait, attempt, progressionCharacterId]);

  useEffect(() => {
    scene.current?.setAppearance(config);
  }, [config]);

  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0 }}>
      <div ref={mount} style={{ width: '100%', height: '100%' }} />
      {failed && (
        <span
          role="status"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            fontSize: 11,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.45)',
            textAlign: 'center',
            padding: 8,
          }}
        >
          Avatar preview unavailable
        </span>
      )}
    </div>
  );
}