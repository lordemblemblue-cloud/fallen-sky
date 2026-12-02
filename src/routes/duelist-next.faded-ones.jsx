import { createFileRoute } from '@tanstack/react-router';
import FadedOnesSoloPreview from '@/components/duelist/campaign/fadedOnes/FadedOnesSoloPreview.jsx';

export const Route = createFileRoute('/duelist-next/faded-ones')({ ssr: false, component: FadedOnesSoloPreview });
