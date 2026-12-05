# Owner-directed biome tree replacement — 2026-12-05

Owner explicitly requested replacement of all trees on the active Fallen Sky map with the nine supplied biome tree designs and automatic distance-dependent polygon detail. Asset: `biome_trees_studio_1k_low_poly_3d_showcase.html`, owner-provided. The supplied version contains nine near-detail procedural builders; its camera zoom and version selector do not implement distance-dependent geometry LOD. Do not confuse WebGPU probing with renderer support.

Scope: active atlas tree scatter and authored tree visuals in `atlasBotanicalReview.mjs`, new isolated tree template module, and focused verification. Review other active map/skyland tree producers before claiming all-world coverage. Preserve terrain, tree positions, collision proxies, protected combat, permissions, quest state and unrelated landscaping. Proposed ranges: original <=1000 triangles to 40 m; <=500 to 150 m; <=200 to 400 m, with hysteresis, then cull or use inexpensive silhouettes. Physical GPU and visual testing required; do not merge or deploy without owner approval and coordination with Claude's world ownership. No claim of 60 FPS without measurements.

Status: draft ownership/intake; no main changes; tests and live validation NOT RUN.
