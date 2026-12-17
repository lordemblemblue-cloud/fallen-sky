import { createFileRoute } from '@tanstack/react-router';
import LocalGameSetup from '@/components/games/launch/LocalGameSetup';
export const Route = createFileRoute('/jedi-outcast')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Star Wars Jedi Outcast · Adam X Eve Games' }] }),
  component: LocalGameSetup,
});
