// The live scene can finish (or fail) before Play. Check its snapshot after
// subscribing. Re-read the requested variant if graphics or the wardrobe change.
export function waitForWorldAvatar({host, expectedUrl, readyUrl, failure, characterId, signal}) {
  return new Promise((resolve, reject) => {
    let timer, deadline;
    const cleanup = () => {
      host.clearTimeout(timer);
      host.clearTimeout(deadline);
      host.removeEventListener('game3dWorldAvatarReady', ready);
      host.removeEventListener('game3dWorldAvatarLoadError', failed);
      host.removeEventListener('game3dWorldCompileProgress', progress);
      signal?.removeEventListener('abort', abort);
    };
    const stop = message => { cleanup(); reject(new Error(message)); };
    const abort = () => stop('World entry cancelled.');
    const timeout = () => stop('Your character took too long to load. Retry world.');
    const progress = () => {
      host.clearTimeout(timer);
      timer = host.setTimeout(timeout, 30000);
    };
    const ready = ({detail}) => {
      if (!detail?.modelUrl || detail.modelUrl !== expectedUrl()) return;
      if (detail.characterId && detail.characterId !== characterId) return;
      cleanup();
      resolve();
    };
    const failed = ({detail}) => {
      if (detail?.modelUrl && detail.modelUrl !== expectedUrl()) return;
      stop(detail?.message || 'The character could not load.');
    };
    if (signal?.aborted) { abort(); return; }
    host.addEventListener('game3dWorldAvatarReady', ready);
    host.addEventListener('game3dWorldAvatarLoadError', failed);
    host.addEventListener('game3dWorldCompileProgress', progress);
    signal?.addEventListener('abort', abort, {once:true});
    progress();
    deadline = host.setTimeout(timeout, 150000);
    const error = failure();
    if (error && (!error.modelUrl || error.modelUrl === expectedUrl())) failed({detail:error});
    // Characters sharing a ready body reuse the actor. Appearance is applied separately.
    else ready({detail:{modelUrl:readyUrl()}});
  });
}
