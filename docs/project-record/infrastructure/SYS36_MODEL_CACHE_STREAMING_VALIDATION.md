# SYS36 — Model-cache and streaming validation

**Documentation-only review candidate. No production change or acceptance.**

Pinned main: `c52d877e117df0965f332f36c966c197b1e6fe45`. Agent: `chatgpt-infrastructure-sys33-42-20261129-0235Z`. Exclusive path: this dossier. SYS37 resource-disposal dossier is the next reservation. SYS35 remains with the existing WebGPU migration agent; its exact automation scope could not be retrieved. No renderer, terrain, asset, loader, server, workflow, shared runtime, configuration or deployment changes.

## Existing work and ownership

- Model-cache and low-poly part 2 merged in [032897d9](https://github.com/lordemblemblue-cloud/fallen-sky/commit/032897d950b017cb036229727c19f7e57d0e10fb).
- Existing [low-poly documentation](../../GAME3D_LOW_POLY_20261122.md) describes bytes-only caching, shared NPC model parsing, reduced texture resolution, and draw-group consolidation. These are established implementation choices, not new performance claims.
- The project's current record states the previous Wolfveil map is superseded. Do not restore old terrain, routes, cave geometry or placements to test this system. New scene routes need terrain-owner approval and a reachable staging world.
- [SYS35 coordination notice](https://github.com/lordemblemblue-cloud/fallen-sky/pull/238#issuecomment-7250032990) and [low-poly coordination notice](https://github.com/lordemblemblue-cloud/fallen-sky/pull/290#issuecomment-7250033297) preserve existing source ownership.

## Source inspection

| Source | Git blob |
| --- | --- |
| src/components/game3d/performance/Game3DModelCache.mjs | 26049708282822e28dd77a0b7a2dbb8777ebc397 |
| src/components/game3d/performance/Game3DPerformanceBootstrap.jsx | e103b17bd71d249d57e6845642cb78a5ac28ceab |
| tests/game3d-low-poly-world-2.test.mjs | e36a1cde68b5f81b3198fe690e3bd1bcae5fa0eb |

The model cache installs once per page over Three.js Cache. It accepts ArrayBuffer model files, not parsed models or GPU objects, evicts least-recently-used entries and maintains hit/miss/byte counters. Default cap is 192 MiB, or 64 MiB for coarse-pointer devices or reported device memory of at most 4 GB. The bootstrap also attempts to register an optional public static asset service worker; its behavior and cache are separate from the in-page model-byte cap. The page lifetime, loader/parse ownership and GPU resource lifetime must not be conflated.

The existing tests cover cache eviction, draw-group consolidation, shared NPC parsing and texture downsizing, world-entry watchdog and integration anchors. These native repository tests were inspected, not run in this pass.

## Executed isolated model-cache checks

Fetched exact source at pinned main. Removed only the Three.js import/export wrappers for in-memory execution; explicitly passed a fake Cache object and real JavaScript ArrayBuffer instances. No native Three.js package, browser, service worker, renderer, scene, or GPU was executed.

| Expected behavior | Observed |
| --- | --- |
| Desktop cap | 201326592 bytes (192 MiB) |
| Coarse pointer cap | 67108864 bytes (64 MiB) |
| Reported 4 GB device memory cap | 67108864 bytes (64 MiB) |
| Image, blob and data keys rejected | pass |
| Model URLs with query/uppercase extension accepted | pass |
| LRU eviction under a 10-byte fixture cap | 8 bytes retained; one eviction; oldest nonrecent file absent |
| Replacing a 7-byte entry with a 3-byte entry | 3 bytes accounted |
| Controller clear | 0 files + 0 bytes |
| Oversized entry and non-byte object ignored | 0 files |

**9/9 expected behavior checks matched.** Additional three diagnostic assertions reproduced the following edge cases. They are not acceptance passes and are not confirmed in production.

| Diagnostic setup | Observed | Consequence if this input occurs |
| --- | --- | --- |
| Fake underlying Cache already holds a 20-byte model; install with 10-byte cap; read model | Returns 20 bytes; stats reports 0 bytes | Untracked existing entry can evade accounting and cap |
| Add 7 bytes, then clear underlying Cache directly | Controller stats still reports 7 bytes | Stale accounting and later unnecessary eviction |
| Install with explicitly supplied NaN maxBytes; add 20 bytes | 20 bytes retained | Comparisons do not enforce a numeric cap |

The first two diagnostics require verification against real Three.js Cache and actual caller ordering. The third requires an invalid explicit override; the default bootstrap call was not shown to supply such an override. Do not characterize these as live memory leaks or demonstrated performance regressions.

## Proposed repair and validation contract (not applied)

1. Define one authoritative cache accounting owner. At installation reconcile preexisting entries: either adopt valid model buffers into the LRU with full accounting and evict down to the limit, or isolate/clear the eligible model namespace with explicit owner approval. Do not silently delete another consumer's non-model data.
2. Reject invalid limits before enabling cache; permit an explicit zero only if its documented semantics are disabled storage. Require finite nonnegative safe integer bytes. Keep current 192/64 MiB defaults until measured device evidence supports a change.
3. Coordinate Three.js Cache remove and clear behavior: if external callers exist, route them through synchronized bookkeeping or use an isolated adapter. Preserve documented semantics and do not change shared global APIs without runtime owner review. Detached buffers and externally modified/missing entries should not leave stale byte counts.
4. Keep raw model bytes separate from parsed scene instances, textures and GPU resources. Never reuse disposed scene-bound GPU resources just because a download buffer remains cached. Shared per-mount model parsing can be optimized only with correct ownership/refcounts and teardown.
5. Preserve existing public guest entry and asset restrictions. Do not treat asset-cache hits as authorization, offline save persistence or private-file access. Validate service-worker scope independently.
6. Do not derive actual GPU memory from raw byte-cache stats. Record CPU bytes, renderer texture/geometry counters, request transfer bytes and process/GPU memory separately.

### Proposed regression suite after source ownership clearance

- Existing integration suite: `node --test tests/game3d-low-poly-world-2.test.mjs` against locked dependencies.
- Add tests for pre-existing buffers, invalid/zero/fractional/oversized cap, external removal and clear, detached buffers, replacements, cap enforcement and repeated install. Assert exact accounting and no eviction of unrelated resources.
- Test concurrent requests, load failures, late completions after scene teardown and alternating approved scene transitions. Validate with actual loader and browser; no fake performance values.
- Repeat cold entry, warm entry and five or more repeated gate transitions on the same approved route; capture exact main/head, renderer, device, resolution, graphics preset, cache state and data-transfer counters. Compare like for like, including warm/cold browser HTTP/service-worker cache.
- Test desktop, mobile/coarse pointer, low-memory device, WebGPU and WebGL fallback, loss/recovery, avatar/model swaps, repeated scene disposal. Inspect visual parity and loading/error handling.
- Run lint/build, native regression suite and required security/publishing checks. Compare baseline failures before attribution.

## Acceptance and remaining dependencies

The merged November 23 documentation reports a historical hidden-pane tour that loaded 67.1 MB of model files per hop before part 2 and 0 MB after, with 49 files/123 MB held across the tour. These measurements used the old world and a particular test setup. They are not current replacement-world, physical-device or production benchmarks. No new speedup or FPS measurement was made.

Current status: 9 expected checks and 3 diagnostic observations executed in isolation; production candidate not authored, native repository suite/lint/build/browser/device checks NOT RUN. Approved replacement-world scene registry, source ownership and live world access remain outstanding. Existing WebGPU owner retains SYS35; no claim of global coordination completion. SYS37 is reserved for a separate documentation-only effects/resource disposal audit, not promoted yet.
