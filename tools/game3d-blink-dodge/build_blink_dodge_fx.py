# The blink dodge's effect assets (vfx/Game3DBlinkDodgeVfx.mjs), made in Blender, headless:
#
#   blender -b --factory-startup -P tools/game3d-blink-dodge/build_blink_dodge_fx.py -- <out dir> [<preview dir>]
#
#   blink_ink.png        512 x 512 mask, tileable both ways, baked from shader nodes (Cycles, emission):
#                          R  dry-brush streaks along U ("flying white": the bristles' gaps in a fast stroke)
#                          G  wet ink wash: soft blotches with bleeding edges
#                          B  speckle: ink spatter dots, in loose clusters
#   blink_dodge_fx.glb   BlinkDodge_Trail: one mesh, one draw. A brush stroke one unit long from the origin along
#                        +Z (glTF axes), pressed down at its start and lifted to a thread at its end, twisting so some
#                        face of it shows from every side; two spirit threads winding round it; a few flying dashes.
#                          TEXCOORD_0  u along the whole trail (0 where the hero vanished, 1 where they arrive),
#                                      v across the strand
#                          TEXCOORD_1  x the strand's own random seed, y its kind (0 stroke, 0.5 thread, 1 dash)
#   (preview dir)        blink_trail_blender.png: the stroke with the baked ink on it, as a check of the assets
#
# Everything is generated here: no outside model, texture or reference is read. Deterministic (fixed seeds).
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if not argv:
    raise SystemExit('usage: blender -b --factory-startup -P build_blink_dodge_fx.py -- <out dir> [<preview dir>]')
OUT_DIR = os.path.abspath(argv[0])
PREVIEW_DIR = os.path.abspath(argv[1]) if len(argv) > 1 else None
os.makedirs(OUT_DIR, exist_ok=True)
if PREVIEW_DIR:
    os.makedirs(PREVIEW_DIR, exist_ok=True)

TEXTURE_SIZE = 512
TAU = math.tau

# ------------------------------------------------------------------------------------------------- a clean scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights):
    for item in list(block):
        block.remove(item)
scene = bpy.context.scene


def new_material(name):
    material = bpy.data.materials.new(name)
    try:
        material.use_nodes = True
    except Exception:  # always node-based in newer versions
        pass
    material.node_tree.nodes.clear()
    return material


# ------------------------------------------------------------------------------------------------ the ink texture
# Noise that tiles: each UV axis is wrapped round a circle, so the 4D noise is sampled on a torus and u = 0 meets
# u = 1 (and v likewise). A circle's radius sets how many features fit along that axis.
def build_ink_material():
    material = new_material('BlinkInk_Bake')
    tree = material.node_tree
    nodes, links = tree.nodes, tree.links

    def node(kind, **props):
        made = nodes.new(kind)
        for key, value in props.items():
            setattr(made, key, value)
        return made

    def math_node(operation, a, b=None):
        made = node('ShaderNodeMath', operation=operation)
        for index, value in enumerate((a, b)):
            if value is None:
                continue
            if isinstance(value, (int, float)):
                made.inputs[index].default_value = value
            else:
                links.new(value, made.inputs[index])
        return made.outputs[0]

    coord = node('ShaderNodeTexCoord')
    split = node('ShaderNodeSeparateXYZ')
    links.new(coord.outputs['UV'], split.inputs[0])
    angle_u = math_node('MULTIPLY', split.outputs['X'], TAU)
    angle_v = math_node('MULTIPLY', split.outputs['Y'], TAU)
    cos_u, sin_u = math_node('COSINE', angle_u), math_node('SINE', angle_u)
    cos_v, sin_v = math_node('COSINE', angle_v), math_node('SINE', angle_v)

    def torus(radius_u, radius_v, offset=0.0):
        vector = node('ShaderNodeCombineXYZ')
        links.new(math_node('ADD', math_node('MULTIPLY', cos_u, radius_u), offset), vector.inputs[0])
        links.new(math_node('ADD', math_node('MULTIPLY', sin_u, radius_u), offset * 0.37), vector.inputs[1])
        links.new(math_node('ADD', math_node('MULTIPLY', cos_v, radius_v), offset * 1.91), vector.inputs[2])
        return vector.outputs[0], math_node('ADD', math_node('MULTIPLY', sin_v, radius_v), offset * 0.53)

    def noise(radius_u, radius_v, offset, detail, roughness, distortion=0.0):
        made = node('ShaderNodeTexNoise', noise_dimensions='4D')
        vector, w = torus(radius_u, radius_v, offset)
        links.new(vector, made.inputs['Vector'])
        links.new(w, made.inputs['W'])
        made.inputs['Scale'].default_value = 1.0
        made.inputs['Detail'].default_value = detail
        made.inputs['Roughness'].default_value = roughness
        made.inputs['Distortion'].default_value = distortion
        return made.outputs[0]  # the factor

    def ramp(value, stops):
        made = node('ShaderNodeValToRGB')
        elements = made.color_ramp.elements
        while len(elements) < len(stops):
            elements.new(0.5)
        for element, (position, level) in zip(elements, stops):
            element.position = position
            element.color = (level, level, level, 1.0)
        links.new(value, made.inputs[0])
        return made.outputs[0]

    # R: bristle streaks. Long along U, many across V; a finer pass breaks them into the dry gaps of a fast stroke.
    bristles = ramp(noise(0.16, 7.5, 3.1, 2.0, 0.55), [(0.38, 0.0), (0.6, 1.0)])
    gaps = ramp(noise(0.9, 21.0, 11.7, 3.0, 0.6), [(0.34, 0.0), (0.56, 1.0)])
    streaks = math_node('MULTIPLY', bristles, math_node('ADD', math_node('MULTIPLY', gaps, 0.75), 0.25))
    # G: the wash. Soft, warped blotches whose edges bleed.
    wash = ramp(noise(0.95, 0.95, 23.4, 4.0, 0.58, 0.9), [(0.3, 0.0), (0.5, 0.45), (0.74, 1.0)])
    # B: spatter. Small round dots, thinned out into loose clusters.
    voronoi = node('ShaderNodeTexVoronoi', voronoi_dimensions='4D', feature='F1')
    dots_vector, dots_w = torus(5.5, 5.5, 41.0)
    links.new(dots_vector, voronoi.inputs['Vector'])
    links.new(dots_w, voronoi.inputs['W'])
    voronoi.inputs['Scale'].default_value = 1.0
    dots = ramp(voronoi.outputs['Distance'], [(0.14, 1.0), (0.36, 0.0)])
    clusters = ramp(noise(1.5, 1.5, 57.9, 2.0, 0.5), [(0.4, 0.0), (0.56, 1.0)])
    spatter = math_node('MULTIPLY', dots, clusters)

    combine = node('ShaderNodeCombineColor', mode='RGB')
    links.new(streaks, combine.inputs[0])
    links.new(wash, combine.inputs[1])
    links.new(spatter, combine.inputs[2])
    emission = node('ShaderNodeEmission')
    links.new(combine.outputs[0], emission.inputs['Color'])
    output = node('ShaderNodeOutputMaterial')
    links.new(emission.outputs[0], output.inputs['Surface'])
    return material


def bake_ink_texture(path):
    image = bpy.data.images.new('blink_ink', TEXTURE_SIZE, TEXTURE_SIZE, alpha=False, float_buffer=False)
    image.colorspace_settings.name = 'Non-Color'
    material = build_ink_material()
    target = material.node_tree.nodes.new('ShaderNodeTexImage')
    target.image = image
    material.node_tree.nodes.active = target
    target.select = True

    bpy.ops.mesh.primitive_plane_add(size=1.0)
    plane = bpy.context.active_object
    plane.name = 'BlinkInk_BakePlane'
    plane.data.materials.append(material)

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 1
    scene.render.bake.use_clear = True
    scene.render.bake.margin = 0
    bpy.ops.object.select_all(action='DESELECT')
    plane.select_set(True)
    bpy.context.view_layer.objects.active = plane
    bpy.ops.object.bake(type='EMIT')

    image.filepath_raw = path
    image.file_format = 'PNG'
    image.save()
    bpy.data.objects.remove(plane, do_unlink=True)
    return image


# --------------------------------------------------------------------------------------------------- the trail
# Blender axes: the trail runs along -Y (glTF +Z), Z is up, X to the side. Lengths are metres for the across and up
# axes; along the trail the mesh is one unit long and the game stretches it to the blink's own reach.
def envelope(t):
    return math.sin(math.pi * min(1.0, max(0.0, t))) ** 0.6


def smoothstep(a, b, x):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * (3.0 - 2.0 * u)


def path_point(t):
    # a slow double curve, flat at both ends so the stroke starts and ends exactly on the two spots
    side = 0.055 * math.sin(TAU * 1.0 * t + 0.4) * envelope(t)
    lift = 0.07 * math.sin(TAU * 0.75 * t + 2.2) * envelope(t)
    return Vector((side, -t, lift))


def add_strand(bm, uv, uv2, center, across, half_width, t0, t1, segments, cross, seed, kind):
    rows = []
    for i in range(segments + 1):
        t = t0 + (t1 - t0) * i / segments
        c, s, w = center(t), across(t), half_width(t)
        rows.append([(bm.verts.new(c + s * ((j / cross) * 2.0 - 1.0) * w), t, j / cross) for j in range(cross + 1)])
    for i in range(segments):
        for j in range(cross):
            corners = (rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
            face = bm.faces.new([corner[0] for corner in corners])
            face.smooth = True
            for loop, (_, t, a) in zip(face.loops, corners):
                loop[uv].uv = (t, a)
                loop[uv2].uv = (seed, kind)


def build_trail():
    rng = random.Random(20261128)
    mesh = bpy.data.meshes.new('BlinkDodge_Trail')
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    uv2 = bm.loops.layers.uv.new('Strand')

    # the stroke: pressed down where the hero stood, swelling, then lifted to a thread where they arrive
    def stroke_width(t):
        press = smoothstep(0.0, 0.1, t) ** 0.7
        lift = 1.0 - smoothstep(0.3, 1.0, t) ** 0.85
        return 0.004 + 0.165 * press * (0.12 + 0.88 * lift)

    def stroke_across(t):
        angle = 0.35 + TAU * 0.8 * t  # most of a turn: some face of the stroke shows from every side
        return Vector((math.cos(angle), 0.0, math.sin(angle)))

    add_strand(bm, uv, uv2, path_point, stroke_across, stroke_width, 0.0, 1.0, 56, 4, rng.random(), 0.0)

    # two spirit threads winding round the stroke, opposite each other, a little ahead of and behind it
    for index in range(2):
        phase = index * math.pi + 0.9
        turns = 1.35 + 0.25 * index
        start, end = 0.03 + 0.05 * index, 0.97 - 0.04 * index

        def around(t, phase=phase, turns=turns):
            angle = phase + TAU * turns * t
            return Vector((math.cos(angle), 0.0, math.sin(angle)))

        def thread_center(t, around=around):
            return path_point(t) + around(t) * (0.03 + 0.2 * envelope(t))

        def thread_across(t, phase=phase, turns=turns):
            angle = phase + TAU * turns * t + math.pi / 2.0
            return Vector((math.cos(angle), 0.0, math.sin(angle)))

        def thread_width(t, start=start, end=end):
            return 0.002 + 0.013 * envelope((t - start) / (end - start))

        add_strand(bm, uv, uv2, thread_center, thread_across, thread_width, start, end, 48, 1, rng.random(), 0.5)

    # flying dashes: short pointed flecks of ink thrown off along the way
    for _ in range(14):
        at = 0.06 + 0.86 * rng.random()
        length = 0.035 + 0.05 * rng.random()
        angle = rng.random() * TAU
        radius = 0.08 + 0.26 * rng.random() * envelope(at) + 0.04
        offset = Vector((math.cos(angle), 0.0, math.sin(angle))) * radius
        tilt = rng.random() * TAU
        size = 0.012 + 0.02 * rng.random()

        def dash_center(t, offset=offset):
            return path_point(t) + offset

        def dash_across(t, tilt=tilt):
            return Vector((math.cos(tilt), 0.0, math.sin(tilt)))

        def dash_width(t, at=at, length=length, size=size):
            return 0.001 + size * math.sin(math.pi * min(1.0, max(0.0, (t - at) / length)))

        add_strand(bm, uv, uv2, dash_center, dash_across, dash_width, at, at + length, 2, 1, rng.random(), 1.0)

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    trail = bpy.data.objects.new('BlinkDodge_Trail', mesh)
    scene.collection.objects.link(trail)
    return trail


def export_glb(trail, path):
    bpy.ops.object.select_all(action='DESELECT')
    trail.select_set(True)
    bpy.context.view_layer.objects.active = trail
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='NONE',
        export_vertex_color='NONE', export_animations=False, export_cameras=False, export_lights=False,
    )


# ------------------------------------------------------------------------------------------------ a check picture
def render_preview(trail, image, path):
    material = new_material('BlinkDodge_Preview')
    tree = material.node_tree
    nodes, links = tree.nodes, tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (1.0, 1.0, 1.0)
    links.new(coord.outputs['UV'], mapping.inputs['Vector'])
    ink = nodes.new('ShaderNodeTexImage')
    ink.image = image
    links.new(mapping.outputs['Vector'], ink.inputs['Vector'])
    channels = nodes.new('ShaderNodeSeparateColor')
    links.new(ink.outputs['Color'], channels.inputs[0])
    uv_split = nodes.new('ShaderNodeSeparateXYZ')
    links.new(coord.outputs['UV'], uv_split.inputs[0])
    # jade where the hero stood, azurite along the way, a cinnabar tip
    ramp = nodes.new('ShaderNodeValToRGB')
    stops = [(0.0, (0.07, 0.78, 0.62, 1.0)), (0.55, (0.12, 0.3, 0.86, 1.0)), (1.0, (0.92, 0.25, 0.2, 1.0))]
    while len(ramp.color_ramp.elements) < len(stops):
        ramp.color_ramp.elements.new(0.5)
    for element, (position, color) in zip(ramp.color_ramp.elements, stops):
        element.position, element.color = position, color
    links.new(uv_split.outputs['X'], ramp.inputs[0])
    alpha = nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY_ADD'
    links.new(channels.outputs[0], alpha.inputs[0])
    alpha.inputs[1].default_value = 0.6
    alpha.inputs[2].default_value = 0.35
    emission = nodes.new('ShaderNodeEmission')
    emission.inputs['Strength'].default_value = 1.4
    links.new(ramp.outputs[0], emission.inputs['Color'])
    clear = nodes.new('ShaderNodeBsdfTransparent')
    mix = nodes.new('ShaderNodeMixShader')
    links.new(alpha.outputs[0], mix.inputs[0])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(emission.outputs[0], mix.inputs[2])
    output = nodes.new('ShaderNodeOutputMaterial')
    links.new(mix.outputs[0], output.inputs['Surface'])
    trail.data.materials.append(material)
    trail.scale = (1.0, 3.5, 1.0)  # the blink's full reach
    trail.location = (0.0, 1.75, 0.0)

    world = bpy.data.worlds.new('BlinkDodge_Paper') if not scene.world else scene.world
    scene.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    background = world.node_tree.nodes.get('Background')
    if background:
        background.inputs['Color'].default_value = (0.05, 0.055, 0.075, 1.0)
        background.inputs['Strength'].default_value = 1.0

    camera = bpy.data.objects.new('BlinkDodge_Camera', bpy.data.cameras.new('BlinkDodge_Camera'))
    scene.collection.objects.link(camera)
    camera.location = (3.3, -1.1, 1.25)
    target = Vector((0.0, 0.0, 0.0))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = 40
    scene.camera = camera
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 1100, 420
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    trail.data.materials.clear()
    trail.scale = (1.0, 1.0, 1.0)
    trail.location = (0.0, 0.0, 0.0)
    bpy.data.objects.remove(camera, do_unlink=True)


ink_image = bake_ink_texture(os.path.join(OUT_DIR, 'blink_ink.png'))
trail_object = build_trail()
export_glb(trail_object, os.path.join(OUT_DIR, 'blink_dodge_fx.glb'))
if PREVIEW_DIR:
    render_preview(trail_object, ink_image, os.path.join(PREVIEW_DIR, 'blink_trail_blender.png'))
print('BLINK_DODGE_FX_OK', OUT_DIR, 'triangles', sum(len(p.vertices) - 2 for p in trail_object.data.polygons))
