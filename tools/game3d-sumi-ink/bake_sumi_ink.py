# Sumi-e ink textures for Fallen Sky's weapon attacks (docs/game3d/SUMI_INK_ATTACKS_20261128.md).
#
# Run it headless, in its own Blender process (never in an open Blender window):
#   blender -b --factory-startup -P tools/game3d-sumi-ink/bake_sumi_ink.py -- <out_dir> [--seed N] [--preview <dir>]
# or `node tools/game3d-sumi-ink/build.mjs`, which does exactly that.
#
# What it makes. Ink is modelled as geometry and rendered top-down (Cycles, CPU, orthographic camera) as data, not
# as a lit picture:
#   - splashes: metaball pools with tendrils and flying drops that grow frame by frame (8 frames), the spray thrown
#     towards +x (the direction the ink was hit or cut), so the game turns +x along the blow;
#   - flicks: a short burst of drops and streaks thrown along +x from the left of the cell (4 frames), for the bow;
#   - drops: four single shapes (a round drop, a streak, a small splatter, specks) for the drops flying off a hit;
#   - brush strokes: four strokes laid down by ~60 bristles (curves with a per-point ink load), wet and dense where the
#     brush presses and broken into dry streaks where it runs out of ink, for the trail a blade's swing leaves.
# Each render writes R = how deep the ink lies (the surface's height), B = the wet highlight its own surface normal
# catches (the glass sheen), alpha = coverage. The packer adds G = the bleed: the coverage blurred outward, where the
# weapon's colour soaks past the black ink's edge. The atlases are linear data (load them as NoColorSpace).
#
# Outputs (in <out_dir>): sumi_ink_splash.png (1024x1024, 4x4 cells of 256), sumi_ink_brush.png (1024x512, four
# 1024x128 strokes) and manifest.json (layout, source, settings and the files' sha256). --preview writes contact
# sheets of the finished look in the three weapon colours.
import bpy
import sys
import os
import math
import random
import json
import time
import hashlib
import numpy as np

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if not ARGV:
    raise SystemExit('usage: blender -b --factory-startup -P bake_sumi_ink.py -- <out_dir> [--seed N] [--preview <dir>]')
OUT_DIR = os.path.abspath(ARGV[0])


def opt(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV and ARGV.index(name) + 1 < len(ARGV) else default


SEED = int(opt('--seed', '1128'))
PREVIEW_DIR = opt('--preview')
SAMPLES = int(opt('--samples', '24'))
os.makedirs(OUT_DIR, exist_ok=True)
TMP_DIR = os.path.join(OUT_DIR, '_frames')
os.makedirs(TMP_DIR, exist_ok=True)

CELL = 256          # splash atlas cell, px
SPLASH_GRID = 4     # 4x4 cells
SPLASH_FRAMES = 8   # cells 0-7
FLICK_FRAMES = 4    # cells 8-11
DROP_CELLS = 4      # cells 12-15
STROKE_W, STROKE_H, STROKES = 1024, 128, 4
SUPERSAMPLE = 2     # render at 2x, box-filter down
# the wet highlight: half vector of a light up and to the left of the camera, which looks straight down
HALF = (-0.32, 0.42, 1.0)
_h = math.sqrt(sum(c * c for c in HALF))
HALF = tuple(c / _h for c in HALF)
SHEEN_POWER = 40.0

# ---------------------------------------------------------------------------------------------------------------
# scene


def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for block in (bpy.data.metaballs, bpy.data.curves, bpy.data.meshes, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            block.remove(item)


def setup_render(scene, width, height):
    scene.render.engine = 'CYCLES'
    try:
        scene.cycles.device = 'CPU'
    except Exception:
        pass
    scene.cycles.samples = SAMPLES
    for key, value in (('use_denoising', False), ('use_adaptive_sampling', False), ('max_bounces', 0),
                       ('diffuse_bounces', 0), ('glossy_bounces', 0), ('transmission_bounces', 0),
                       ('transparent_max_bounces', 8), ('seed', 0)):
        try:
            setattr(scene.cycles, key, value)
        except Exception:
            pass
    scene.render.film_transparent = True
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.use_compositing = False
    scene.render.use_sequencer = False
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = max(1, min(6, os.cpu_count() or 4))
    settings = scene.render.image_settings
    settings.file_format = 'OPEN_EXR'
    settings.color_depth = '32'
    try:
        settings.exr_codec = 'ZIP'
    except Exception:
        pass
    scene.view_settings.view_transform = 'Standard'
    if scene.world is None:
        scene.world = bpy.data.worlds.new('InkWorld')
    try:
        scene.world.use_nodes = True
        bg = scene.world.node_tree.nodes.get('Background')
        if bg:
            bg.inputs['Color'].default_value = (0, 0, 0, 1)
            bg.inputs['Strength'].default_value = 0
    except Exception:
        pass


def make_camera(scene, ortho_scale):
    data = bpy.data.cameras.new('InkCamera')
    data.type = 'ORTHO'
    data.ortho_scale = ortho_scale
    data.clip_start = 0.01
    data.clip_end = 20
    cam = bpy.data.objects.new('InkCamera', data)
    cam.location = (0, 0, 5)
    cam.rotation_euler = (0, 0, 0)  # looks down -Z: image right = +x, image up = +y
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def ink_data_material():
    """Emission (R = surface height, G = 0, B = wet highlight): data, rendered without any lighting."""
    mat = bpy.data.materials.new('InkData')
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    for node in list(nodes):
        nodes.remove(node)
    geo = nodes.new('ShaderNodeNewGeometry')
    sep = nodes.new('ShaderNodeSeparateXYZ')
    links.new(geo.outputs['Position'], sep.inputs[0])
    dot = nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    links.new(geo.outputs['Normal'], dot.inputs[0])
    dot.inputs[1].default_value = HALF
    clamp = nodes.new('ShaderNodeMath')
    clamp.operation = 'MAXIMUM'
    clamp.inputs[1].default_value = 0.0
    links.new(dot.outputs['Value'], clamp.inputs[0])
    power = nodes.new('ShaderNodeMath')
    power.operation = 'POWER'
    power.inputs[1].default_value = SHEEN_POWER
    links.new(clamp.outputs[0], power.inputs[0])
    combine = nodes.new('ShaderNodeCombineXYZ')
    links.new(sep.outputs['Z'], combine.inputs['X'])
    links.new(power.outputs[0], combine.inputs['Z'])
    emit = nodes.new('ShaderNodeEmission')
    emit.inputs['Strength'].default_value = 1.0
    links.new(combine.outputs[0], emit.inputs['Color'])
    out = nodes.new('ShaderNodeOutputMaterial')
    links.new(emit.outputs[0], out.inputs['Surface'])
    return mat


def render_to_array(scene, name):
    """Render the scene, return its pixels as float32 (h, w, 4), row 0 at the bottom (Blender's order)."""
    path = os.path.join(TMP_DIR, name + '.exr')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    return arr.reshape(h, w, 4)


def downsample(arr, f):
    h, w, c = arr.shape
    return arr.reshape(h // f, f, w // f, f, c).mean(axis=(1, 3))

# ---------------------------------------------------------------------------------------------------------------
# shapes (all deterministic from SEED)


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0))) if e1 != e0 else (1.0 if x >= e1 else 0.0)
    return t * t * (3 - 2 * t)


def ease_out(t, k=2.4):
    return 1.0 - (1.0 - min(1.0, max(0.0, t))) ** k


def splash_plan(rng):
    """Elements of one splash: (kind, final x, y, radius, distance from the centre)."""
    els = []
    for _ in range(rng.randint(11, 15)):  # the pool where the ink lands, pushed a little along the blow (+x)
        a, r = rng.uniform(0, 2 * math.pi), abs(rng.gauss(0, 0.075))
        els.append(('core', math.cos(a) * r + 0.06, math.sin(a) * r * 0.8, rng.uniform(0.11, 0.2), r * 0.5))
    arms = rng.randint(8, 12)
    for i in range(arms):
        spray = rng.random() < 0.72
        ang = rng.gauss(0, 0.7) if spray else rng.uniform(-math.pi, math.pi)
        reach = rng.uniform(0.18, 0.46) * (1.0 + 0.6 * max(0.0, math.cos(ang)))
        reach = min(reach, 0.8)
        curl = rng.uniform(-0.9, 0.9)
        r0, r1 = rng.uniform(0.05, 0.085), rng.uniform(0.014, 0.026)
        beads, phase = rng.uniform(18, 34), rng.uniform(0, 6.28)
        s = 0.1
        while s < reach:
            k = s / reach
            a = ang + curl * k * k * 0.6
            rad = (r0 + (r1 - r0) * k ** 0.7) * (1.0 + 0.3 * math.sin(s * beads + phase))
            els.append(('arm', math.cos(a) * s, math.sin(a) * s, rad, s))
            s += max(0.012, rad * 0.45)
        a = ang + curl * 0.6
        # the tendril ends in a round drop, and sometimes throws one or two more
        els.append(('drop', math.cos(a) * reach, math.sin(a) * reach, r1 * rng.uniform(1.6, 2.4), reach))
        for _ in range(rng.randint(0, 2)):
            d = min(0.92, reach + rng.uniform(0.05, 0.18))
            b = a + rng.gauss(0, 0.07)
            els.append(('drop', math.cos(b) * d, math.sin(b) * d, rng.uniform(0.014, 0.034), d))
    for _ in range(rng.randint(6, 10)):  # loose splatter in the spray, each with a short tail back to the centre
        a = rng.gauss(0, 0.55)
        d = rng.uniform(0.32, 0.78)
        r = rng.uniform(0.028, 0.06)
        for j in range(4):
            k = j / 3
            dd = d - k * r * 2.2
            els.append(('drop', math.cos(a) * dd, math.sin(a) * dd, r * (1.0 - 0.6 * k), d))
    for _ in range(rng.randint(16, 26)):  # specks in the spray
        a = rng.gauss(0, 0.62)
        d = rng.uniform(0.3, 0.93)
        els.append(('speck', math.cos(a) * d, math.sin(a) * d, rng.uniform(0.008, 0.02), d))
    return els


def splash_elements(plan, t):
    front = ease_out(t, 2.4) * 0.95
    out = []
    for kind, x, y, r, d in plan:
        if kind == 'core':
            grow = 0.45 + 0.55 * ease_out(t * 2.5, 2.0)
            out.append((x, y, r * grow))
            continue
        if front < d * 0.92:
            continue
        g = smooth(d * 0.92, d * 0.92 + 0.09, front)
        if kind in ('drop', 'speck'):
            fly = 0.82 + 0.18 * ease_out(t, 1.6)  # still travelling outward
            out.append((x * fly, y * fly, r * (0.6 + 0.4 * g)))
        else:
            out.append((x, y, r * g))
    return out


FLICK_ROOT = (-0.6, 0.0)  # where the ink leaves (the bow), cell uv (0.2, 0.5) with the camera's 2.3 x 2.3 view


def flick_plan(rng):
    """A fan of streaks thrown along +x from FLICK_ROOT: (kind, angle, length, head radius, delay)."""
    els = [('root', 0.0, 0.0, 0.07, 0.0)]
    for _ in range(rng.randint(6, 9)):
        els.append(('streak', rng.gauss(0, 0.13), rng.uniform(0.55, 1.45), rng.uniform(0.03, 0.055), rng.uniform(0, 0.25)))
    for _ in range(rng.randint(12, 18)):
        els.append(('speck', rng.gauss(0, 0.2), rng.uniform(0.3, 1.5), rng.uniform(0.008, 0.02), rng.uniform(0, 0.3)))
    return els


def flick_elements(plan, t):
    rx, ry = FLICK_ROOT
    out = []
    for kind, ang, length, r, delay in plan:
        if kind == 'root':
            out.append((rx, ry, r * (0.6 + 0.4 * ease_out(t * 2.0))))
            out.append((rx + 0.06, ry + 0.01, r * 0.7 * ease_out(t * 2.0)))
            continue
        k = ease_out((t - delay) / max(0.05, 1.0 - delay), 2.0)
        if k <= 0:
            continue
        head = length * k
        ca, sa = math.cos(ang), math.sin(ang)
        if kind == 'speck':
            out.append((rx + ca * head, ry + sa * head, r))
            continue
        # a streak: a round drop at its head, a tapering line back towards the root
        tail = min(head, 0.08 + 0.5 * k)
        n = max(3, int(tail / 0.012))
        for j in range(n + 1):
            q = j / n
            d = head - tail * q
            out.append((rx + ca * d, ry + sa * d, r * (1.0 - 0.8 * q) * (1.15 if j == 0 else 1.0)))
    return out


def drop_shapes(rng):
    shapes = []
    shapes.append([(0.0, 0.0, 0.42), (0.52, 0.18, 0.06), (-0.48, -0.3, 0.045)])  # a round drop
    streak = [(0.38, 0.0, 0.3)]
    for j in range(1, 12):  # a streak: the head at +x, the tail thinning back
        k = j / 11
        streak.append((0.38 - 1.12 * k, 0.015 * math.sin(k * 5), 0.3 * (1 - k) ** 0.9 + 0.025))
    shapes.append(streak)
    shapes.append([(rng.gauss(0, 0.18), rng.gauss(0, 0.18), rng.uniform(0.12, 0.28)) for _ in range(8)])
    shapes.append([(rng.uniform(-0.75, 0.75), rng.uniform(-0.75, 0.75), rng.uniform(0.04, 0.11)) for _ in range(13)])
    return shapes


def build_metaball(scene, mat, balls, z_flat=0.24):
    mb = bpy.data.metaballs.new('InkPool')
    mb.resolution = 0.04
    mb.render_resolution = 0.006
    mb.threshold = 0.6
    ob = bpy.data.objects.new('InkPool', mb)
    ob.scale = (1.0, 1.0, z_flat)
    scene.collection.objects.link(ob)
    mb.materials.append(mat)
    for x, y, r in balls:
        if r <= 0.002:
            continue
        el = mb.elements.new()
        el.type = 'BALL'
        el.co = (x, y, 0.0)
        el.radius = r
        el.stiffness = 2.0
    return ob


def brush_stroke(scene, mat, rng, length=7.8):
    """~60 bristles along x (the stroke's direction) from -length/2 to +length/2; y in [-0.45, 0.45]: -y is the
    inner edge (towards the blade's base), +y the outer edge (the blade's tip)."""
    curve = bpy.data.curves.new('Bristles', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = 0.04
    curve.bevel_resolution = 2
    curve.use_fill_caps = True
    arc = rng.uniform(-0.06, 0.06)
    press_at = rng.uniform(0.08, 0.16)
    dry_from = rng.uniform(0.55, 0.72)  # where the brush starts running out of ink
    half = length / 2
    centre = 0.18  # the bundle's middle (y), towards the outer (tip) edge
    n_bristles = rng.randint(64, 76)
    for b in range(n_bristles):
        body = rng.random() < 0.85
        v = rng.uniform(0.0, 1.0) ** (0.8 if body else 1.6)  # 0 = middle of the bundle, 1 = its edge
        side = 1 if rng.random() < 0.42 else -1                # +1 outer (tip side), -1 inner (base side)
        spread = 0.27 if side > 0 else 0.55
        load = dry_from + rng.uniform(-0.12, 0.3) - 0.25 * v - (0.15 if side < 0 else 0.0)  # where it runs dry
        thick = rng.uniform(0.7, 1.25) * (1.0 - 0.45 * v) * (1.0 if body else 0.55)
        phase = rng.uniform(0, 6.28)
        segs, cur, u = [], [], 0.0
        step = 0.005
        # dry streaks ("flying white"): past its load a bristle breaks into dashes with longer and longer gaps
        gap_until = -1.0
        while u <= 1.0:
            dry = u > load
            if dry and u >= gap_until and rng.random() < 0.05 + 0.3 * (u - load):
                gap_until = u + rng.uniform(0.008, 0.04) * (1 + 3 * (u - load))
            on = not (dry and u < gap_until)
            if on:
                # the bundle's width: narrow entry, wide where the brush presses, narrowing as it lifts
                width = (0.35 + 0.65 * smooth(0.0, press_at + 0.04, u)) * (1.0 - 0.45 * smooth(0.5, 1.0, u))
                taper_in = smooth(0.0, 0.025 + 0.06 * v, u)
                taper_out = 1.0 - smooth(0.86 + 0.1 * rng.random() - 0.1 * v, 1.0, u)
                press = 1.0 + 0.3 * math.exp(-((u - press_at) / 0.08) ** 2)
                fade = 1.0 if not dry else max(0.3, 1.0 - (u - load) * 1.4)
                r = thick * taper_in * taper_out * press * fade * (0.6 + 0.4 * width)
                if r > 0.06:
                    x = -half + length * u
                    y = centre + side * v * spread * width + arc * (2 * u - 1) ** 2 \
                        + 0.01 * math.sin(u * 7 + phase) * v
                    cur.append((x, y, r))
                elif cur:
                    segs.append(cur)
                    cur = []
            elif cur:
                segs.append(cur)
                cur = []
            u += step
        if cur:
            segs.append(cur)
        for seg in segs:
            if len(seg) < 2:
                continue
            spl = curve.splines.new('POLY')
            spl.points.add(len(seg) - 1)
            for i, (x, y, r) in enumerate(seg):
                spl.points[i].co = (x, y, 0.0, 1.0)
                spl.points[i].radius = r
    ob = bpy.data.objects.new('Bristles', curve)
    ob.scale = (1.0, 1.0, 0.45)
    scene.collection.objects.link(ob)
    curve.materials.append(mat)
    return ob

# ---------------------------------------------------------------------------------------------------------------
# packing


def box_blur(a, radius, axis):
    if radius < 1:
        return a
    pad = [(0, 0)] * a.ndim
    pad[axis] = (radius + 1, radius)
    c = np.cumsum(np.pad(a, pad, mode='constant'), axis=axis)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * radius + 1, 2 * radius + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return (hi - lo) / (2 * radius + 1)


def gauss_blur(a, sigma):
    # three box blurs ~ a gaussian
    r = max(1, int(round(math.sqrt(12 * sigma * sigma / 3 + 1) / 2)))
    for _ in range(3):
        a = box_blur(box_blur(a, r, 0), r, 1)
    return a


def to_cell(raw, sigma, density_sigma):
    """Render (premultiplied R = height, B = highlight, A = coverage) -> (RGBA data cell with R still the raw height,
    the ink's density: how much ink lies around each pixel, for normalise_height)."""
    a = np.clip(raw[..., 3], 0, 1)
    height = np.where(a > 1e-4, raw[..., 0] / np.maximum(a, 1e-4), 0.0)
    sheen = np.where(a > 1e-4, raw[..., 2] / np.maximum(a, 1e-4), 0.0)
    bleed = np.clip(gauss_blur(a, sigma) * 1.75, 0, 1)
    return np.stack([height, bleed, np.clip(sheen, 0, 1), a], axis=-1), gauss_blur(a, density_sigma)


def normalise_height(cells, densities):
    """R = how deep the ink lies: mostly how much ink lies around the pixel (a solid pool or a stroke's body is deep, a
    thin tendril, a lone bristle or a drop is shallow), a little of the surface's own height (wet pools darker)."""
    covered = np.concatenate([c[..., 0][c[..., 3] > 0.5] for c in cells]) if cells else np.zeros(1)
    top = float(np.percentile(covered, 97)) if covered.size else 1.0
    for c, density in zip(cells, densities):
        height = np.clip(c[..., 0] / max(top, 1e-6), 0, 1)
        depth = np.clip(np.clip(density, 0, 1) ** 1.3 * 1.05 + height * 0.25 - 0.08, 0, 1)
        c[..., 0] = depth * c[..., 3]
        c[..., 2] = c[..., 2] * c[..., 3]
    return top


def save_png(arr, path):
    h, w, _ = arr.shape
    img = bpy.data.images.new(os.path.basename(path), width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    img.alpha_mode = 'STRAIGHT'
    img.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()

# ---------------------------------------------------------------------------------------------------------------
# preview: the finished look (same compose as the game's shaders), on paper


INK_BLACK = np.array([0.035, 0.04, 0.05])
PAPER = np.array([0.94, 0.91, 0.84])
SHEEN = np.array([0.92, 0.96, 1.0])
WEAPONS = {'dagger': '#DC143C', 'sword': '#DC143C', 'bow': '#00A86B'}  # src/components/game3d/vfx/sumiInk/sumiInkPalette.mjs


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def compose(cell, color_hex):
    d, g, s, a = cell[..., 0], cell[..., 1], cell[..., 2], cell[..., 3]
    col = srgb_to_linear(hex_rgb(color_hex))
    black = srgb_to_linear(INK_BLACK)
    thin = np.where(a > 1e-4, d / np.maximum(a, 1e-4), 0)
    core = np.clip((thin - 0.2) / (0.62 - 0.2), 0, 1)
    core = core * core * (3 - 2 * core)
    body = col[None, None, :] * 0.85 * (1 - core[..., None]) + black[None, None, :] * core[..., None]
    halo = (g * (1 - a))[..., None]
    rim = (np.clip((a - 0.15) / 0.35, 0, 1) * (1 - np.clip((a - 0.5) / 0.45, 0, 1)))[..., None]
    rgb = body * a[..., None] + col * halo * 0.55 + srgb_to_linear(SHEEN) * (s[..., None] * 0.5 + rim * 0.22) * a[..., None]
    alpha = np.clip(a + g * (1 - a) * 0.55, 0, 1)[..., None]
    paper = srgb_to_linear(PAPER)
    out = paper * (1 - alpha) + rgb
    return linear_to_srgb(out)


def write_previews(splash, brush, directory):
    os.makedirs(directory, exist_ok=True)
    written = []
    for weapon, hx in WEAPONS.items():
        sheet = np.concatenate([compose(splash[..., :4], hx)], axis=0)
        rgba = np.concatenate([sheet, np.ones(sheet.shape[:2] + (1,))], axis=-1)
        path = os.path.join(directory, f'sumi_ink_splash_{weapon}.png')
        save_png(rgba, path)
        written.append(path)
        strokes = compose(brush, hx)
        rgba = np.concatenate([strokes, np.ones(strokes.shape[:2] + (1,))], axis=-1)
        path = os.path.join(directory, f'sumi_ink_brush_{weapon}.png')
        save_png(rgba, path)
        written.append(path)
    return written

# ---------------------------------------------------------------------------------------------------------------


def main():
    started = time.time()
    rng = random.Random(SEED)
    scene = bpy.context.scene
    clear_scene()
    mat = ink_data_material()

    # ---- splash atlas: 8 splash frames, 4 flick frames, 4 drops
    setup_render(scene, CELL * SUPERSAMPLE, CELL * SUPERSAMPLE)
    make_camera(scene, 2.3)
    cells = []
    plan = splash_plan(random.Random(rng.randint(0, 1 << 30)))
    for f in range(SPLASH_FRAMES):
        ob = build_metaball(scene, mat, splash_elements(plan, (f + 1) / SPLASH_FRAMES))
        cells.append(downsample(render_to_array(scene, f'splash_{f}'), SUPERSAMPLE))
        bpy.data.objects.remove(ob, do_unlink=True)
    fplan = flick_plan(random.Random(rng.randint(0, 1 << 30)))
    for f in range(FLICK_FRAMES):
        ob = build_metaball(scene, mat, flick_elements(fplan, (f + 1) / FLICK_FRAMES))
        cells.append(downsample(render_to_array(scene, f'flick_{f}'), SUPERSAMPLE))
        bpy.data.objects.remove(ob, do_unlink=True)
    for i, balls in enumerate(drop_shapes(random.Random(rng.randint(0, 1 << 30)))):
        ob = build_metaball(scene, mat, balls)
        cells.append(downsample(render_to_array(scene, f'drop_{i}'), SUPERSAMPLE))
        bpy.data.objects.remove(ob, do_unlink=True)
    cells, densities = zip(*[to_cell(c, sigma=CELL * 0.022, density_sigma=CELL * 0.028) for c in cells])
    cells = list(cells)
    splash_top = normalise_height(cells, densities)
    atlas = np.zeros((CELL * SPLASH_GRID, CELL * SPLASH_GRID, 4), dtype=np.float32)
    for i, cell in enumerate(cells):
        col, row_from_top = i % SPLASH_GRID, i // SPLASH_GRID
        y0 = (SPLASH_GRID - 1 - row_from_top) * CELL  # pixel rows start at the bottom
        atlas[y0:y0 + CELL, col * CELL:(col + 1) * CELL] = cell

    # ---- brush atlas: four strokes, stroke 0 in the top row
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    setup_render(scene, STROKE_W * SUPERSAMPLE, STROKE_H * SUPERSAMPLE)
    make_camera(scene, 8.0)  # 8 x 1 world units: the stroke spans x in [-3.9, 3.9]
    strokes = []
    for i in range(STROKES):
        ob = brush_stroke(scene, mat, random.Random(rng.randint(0, 1 << 30)))
        strokes.append(downsample(render_to_array(scene, f'stroke_{i}'), SUPERSAMPLE))
        bpy.data.objects.remove(ob, do_unlink=True)
    strokes, densities = zip(*[to_cell(s, sigma=STROKE_H * 0.035, density_sigma=STROKE_H * 0.03) for s in strokes])
    strokes = list(strokes)
    brush_top = normalise_height(strokes, densities)
    brush = np.zeros((STROKE_H * STROKES, STROKE_W, 4), dtype=np.float32)
    for i, s in enumerate(strokes):
        y0 = (STROKES - 1 - i) * STROKE_H
        brush[y0:y0 + STROKE_H] = s

    splash_path = os.path.join(OUT_DIR, 'sumi_ink_splash.png')
    brush_path = os.path.join(OUT_DIR, 'sumi_ink_brush.png')
    save_png(atlas, splash_path)
    save_png(brush, brush_path)
    previews = write_previews(atlas, brush, PREVIEW_DIR) if PREVIEW_DIR else []

    manifest = {
        'id': 'sumi-ink-attacks',
        'version': 1,
        'doc': 'docs/game3d/SUMI_INK_ATTACKS_20261128.md',
        'source': {
            'script': 'tools/game3d-sumi-ink/bake_sumi_ink.py',
            'blender': bpy.app.version_string,
            'engine': 'CYCLES (CPU), orthographic top-down, emission data, no lighting',
            'seed': SEED, 'samples': SAMPLES, 'supersample': SUPERSAMPLE,
            'shapes': 'metaballs (splashes, flicks, drops) and beveled bristle curves (strokes), generated by the script',
            'made': time.strftime('%Y-%m-%d'),
        },
        'channels': {
            'r': 'ink depth: 0 bare, 1 where the ink pools (premultiplied by coverage)',
            'g': 'bleed: the coverage blurred outward, where the weapon colour soaks past the edge',
            'b': 'wet glass highlight from the ink surface normal (premultiplied by coverage)',
            'a': 'coverage',
            'colorSpace': 'linear data (NoColorSpace), straight alpha, uv origin bottom left',
        },
        'textures': {
            'splash': {
                'file': 'sumi_ink_splash.png', 'width': CELL * SPLASH_GRID, 'height': CELL * SPLASH_GRID,
                'grid': [SPLASH_GRID, SPLASH_GRID], 'cellOrder': 'left to right, top row first',
                'clips': {
                    'splash': {'firstCell': 0, 'frames': SPLASH_FRAMES, 'spray': '+x', 'centre': [0.5, 0.5]},
                    'flick': {'firstCell': SPLASH_FRAMES, 'frames': FLICK_FRAMES, 'spray': '+x',
                              'origin': [round((FLICK_ROOT[0] + 1.15) / 2.3, 4), round((FLICK_ROOT[1] + 1.15) / 2.3, 4)]},
                    'drops': {'firstCell': SPLASH_FRAMES + FLICK_FRAMES, 'cells': ['round', 'streak', 'splatter', 'specks'],
                              'streakHead': '+x'},
                },
                'heightNormaliser': splash_top,
                'sha256': sha256(splash_path),
            },
            'brush': {
                'file': 'sumi_ink_brush.png', 'width': STROKE_W, 'height': STROKE_H * STROKES,
                'strokes': STROKES, 'stroke': {'u': 'along the swing (0 start, 1 end)', 'v': '0 inner (blade base side), 1 outer (tip side)'},
                'cellOrder': 'stroke 0 in the top row',
                'heightNormaliser': brush_top,
                'sha256': sha256(brush_path),
            },
        },
        'seconds': round(time.time() - started, 1),
    }
    with open(os.path.join(OUT_DIR, 'manifest.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(manifest, f, indent=2)
        f.write('\n')
    for name in os.listdir(TMP_DIR):
        os.remove(os.path.join(TMP_DIR, name))
    os.rmdir(TMP_DIR)
    print('SUMI_INK_DONE', json.dumps({'out': OUT_DIR, 'previews': previews, 'seconds': manifest['seconds']}))


main()
