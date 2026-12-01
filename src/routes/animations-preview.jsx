import { createFileRoute } from '@tanstack/react-router';
import AnimationsPreviewHost from '@/components/game3d/AnimationsPreviewHost';

export const Route = createFileRoute('/animations-preview')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Fallen Sky · Animation Preview' }] }),
  component: AnimationsPreviewRoute,
});

function AnimationsPreviewRoute() {
  return <AnimationsPreviewHost />;
}
