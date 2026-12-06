# Trees, bushes and flowers that move: wind, your touch, and near/far detail (2026-12-06)

Your request: "some of the objects being used, like trees, plants, landscaping, they are HTML files, and they have
physics with them that were built into the actual code. They don't actually work. I need you to correct and rectify it
so it actually works properly. Like, they are affected by [the player's] touch. They move as well from the wind ... if
you're far from them, it seems like a lesser version. As you get closer to them, it kind of turns into a more higher
end version. Make sure that feature works as well." Your answers: the trees in the game now (the low-poly tree studio's
forests and the Stage 10 botanical review, not the unmerged Biome Trees of #721 and #722), and "touch" means the
player's touch.

Code: `src/components/game3d/worlds/fallenSkyAtlas/landscaping/floraMotion.mjs` (wind and touch) and `floraDetail.mjs`
(near and far versions). Tests: `tests/game3d-flora-motion-20261206.test.mjs`. Hand-back record:
[`docs/project-record/handoffs/20261206-claude-flora-physics.md`](../project-record/handoffs/20261206-claude-flora-physics.md).

## 1. Why it did not work

- **The motion stayed behind in the pages.** Your studio pages moved their plants in their own code: the bush studio
  bent every vertex on the CPU each frame and sprang bushes back from a touch, and the other pages used a WebGL shader
  hook. When the plants were brought onto the atlas, only their shapes came along. The game draws with WebGPU, which
  ignores those hooks, so every tree, bush and flower stood perfectly still.
- **Near and far switched by whole areas.** The forests and the botanical trees changed version by 160 m and 190 m
  squares, measured from the square's centre. A tree near the edge of its square could still show its far version
  while you stood next to it (in the built atlas, about one tree in 200). The studio's wildflowers and the botanical
  flowers had no lesser version at all.
- **Bushes vanished near you on WebGPU.** The full-detail ("hero") bushes around you are drawn as one batch whose size
  changed as you walked. The game's 3D library (three.js r171) sizes such a batch once, so after the first change only
  1 or 2 of the 8 nearest bushes were drawn. A plant drawn alone could also appear in another plant's place.

## 2. What happens now

**Wind.** Every studio tree, bush, wildflower, grass tuft and botanical flower sways in the game's wind, on the GPU.
That is the same wind the grass and the weather use, with its direction, strength, gusts and the gust fronts that run
across the land. Each plant bends about its root and nothing stretches. Tops move more than lower parts, neighbouring
plants are out of step, and leaves flutter a little more in gusts. Bushes keep your bush page's own numbers: wood
bends less than leaves and the agave is stiffest.

![Wind: two moments 0.8 s apart; red marks everything that moved](flora-motion-20261206/wind.webp)

**Your touch.** As you walk through plants, the ones within reach of your body are pushed away from you (and a little
along your direction of travel). When you have passed, they spring back upright within about a second. The spring
uses your bush page's numbers (stiffness 44, damping 10.5, the push fading by 0.06 each second). Bushes, flowers and
grass part, trees lean a touch and shake their leaves, and up to 8 touched spots spring back at once along your path.

![Touch: before, walking through, what moved (red), and 3 s after leaving (identical to before)](flora-motion-20261206/touch.webp)

**Near and far versions, plant by plant.** Each tree and flower now picks its version by its own distance from you.
Every plant standing near you is in its full version, and further away it turns into its lesser version. A dead band
stops a plant at the boundary from flickering, and the number of draw calls is the same as before.

| Plants | Full version within | Lesser version out to | From the air |
|---|---|---|---|
| Low-poly forest trees | 110 m (kept until 130 m) | 620 m (further when flying) | all lesser above 90 m |
| Botanical review trees | 105 m (kept until 120 m) | 760 m | all lesser above 120 m |
| Botanical (FloraForge) flowers, **new lesser version** with about a third of the triangles | 45 m | 140 m | all lesser above 60 m |
| Studio wildflowers | 38 m | about 156 m | all lesser above 60 m |
| Bushes | the 8 nearest within 18 m in the page's hero version | the page's game version | all game version from the air |

Grass tufts have one version and are not drawn beyond about 62 m (unchanged).

![The same trees with you beside them (left, full version) and from far away (right, lesser version)](flora-motion-20261206/near-far.webp)

**Bushes on WebGPU.** Every batch of plants now keeps one size for life. A slot that is not in use holds an empty
placement, so nothing has to resize.

![The 8 nearest bushes on WebGPU: before (top, most missing) and now (bottom)](flora-motion-20261206/hero-bushes-webgpu.webp)

## 3. How it was checked

- **Both renderers.** A test garden of your real plants was drawn in a headless browser, on WebGPU (its WebGL2 path)
  and on the classic WebGL fallback. The swaying and bent plants match, to the pixel, a plant-by-plant calculation done
  on the CPU. The only remaining difference between the two renderers is the bush leaves' shading, which already
  differed before this change. It is not motion.
- **The built atlas.** In the real atlas, standing beside a plant always shows its full version: 1,139 forest trees,
  294 botanical trees, 512 botanical flowers and 364 wildflower clusters, with no failures. From 300 m away, trees
  show their lesser version.
- **The feet.** Your feet reach the plants every frame, and nothing changes size while you walk.
- **Test suites.** 12 new tests, plus the existing atlas suites. The only failures are 4 tests that fail the same way
  on main (the fish-dive cave, mound blending and two atlas build checks).

**Not done.** Nobody has played this live in the game yet, and the tree studio's falling leaves are not brought over.
