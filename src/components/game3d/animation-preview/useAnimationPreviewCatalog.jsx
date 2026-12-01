import { useEffect, useState } from 'react';

export default function useAnimationPreviewCatalog(runtime) {
  const [clips, setClips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.resolve(runtime.listClips())
      .then((rows) => { if (active) setClips(rows); })
      .catch((reason) => { if (active) setError(reason?.message || 'Could not load the animation catalog.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; runtime.stop(0.12); };
  }, [runtime]);

  return { clips, loading, error };
}
