import { createFileRoute } from '@tanstack/react-router';
import GamesHub from '@/pages/GamesHub';

// Hub tiles are maintained in components/games/hub/gamesHubCatalog.mjs.
export const Route = createFileRoute('/')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Adam X Eve Games' }] }),
  component: GamesHub,
});
