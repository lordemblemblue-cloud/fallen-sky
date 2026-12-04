import { createFileRoute } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
const Viewer = lazy(() => import('@/components/game3d/worldAtlas/lab/LiveAtlasReview.jsx'));
function Page(){return import.meta.env.DEV ? <Suspense fallback={<p>Loading atlas review…</p>}><Viewer/></Suspense> : <main>Development preview only.</main>}
export const Route = createFileRoute('/fallen-sky-live-review')({ ssr:false, component:Page, head:()=>({meta:[{title:'Fallen Sky | Live atlas review'}]}) });
