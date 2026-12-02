// Browser side of the registry: Vite finds every map package folder by itself, so adding
// src/components/game3d/worldMaps/MAPxx/ (meta.mjs, build.mjs, anchors.json) registers it with no edit here.
// Only the small meta files load eagerly; builds and manifests load when a package is streamed in.
import { createMapRegistry } from './mapRegistry.mjs';

export const MAP_PACKAGE_MODULES = {
  metas: import.meta.glob('../worldMaps/MAP*/meta.mjs', { eager: true }),
  builders: import.meta.glob('../worldMaps/MAP*/build.mjs'),
  anchors: import.meta.glob('../worldMaps/MAP*/anchors.json', { import: 'default' }),
};

export function createBrowserMapRegistry() {
  return createMapRegistry(MAP_PACKAGE_MODULES);
}
