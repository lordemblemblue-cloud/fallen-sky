"""Convert an exported Unreal animation FBX into an animation-only GLB.

Usage:
    blender --background --factory-startup --python unreal_pack_fbx_to_glb.py -- INPUT_ROOT OUTPUT_ROOT

Every AS_*.FBX beneath INPUT_ROOT becomes a GLB at the same relative path beneath OUTPUT_ROOT. Unreal FBX
animation keys commonly begin at frame 1; the FBX exporter's frame numbers are shifted to a zero-based clip
timeline while preserving all key-to-key frame spacing and the original scene rate.
"""
import os
import sys
import traceback
import math

import bpy


def arguments():
    values = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(values) != 2:
        raise SystemExit("usage: blender -b -P unreal_pack_fbx_to_glb.py -- INPUT_ROOT OUTPUT_ROOT")
    return os.path.abspath(values[0]), os.path.abspath(values[1])


def recenter_action(action):
    curves = list(getattr(action, "fcurves", []))
    # Blender 5 stores imported FBX animation curves in layered action channel bags.
    if not curves:
        for layer in getattr(action, "layers", []):
            for strip in layer.strips:
                for slot in getattr(action, "slots", []):
                    bag = strip.channelbag(slot)
                    if bag:
                        curves.extend(bag.fcurves)
    if not curves:
        return action.frame_range[0], action.frame_range[1]
    start = min((key.co.x for curve in curves for key in curve.keyframe_points), default=action.frame_range[0])
    end = max((key.co.x for curve in curves for key in curve.keyframe_points), default=action.frame_range[1])
    for curve in curves:
        for key in curve.keyframe_points:
            key.co.x -= start
            key.handle_left.x -= start
            key.handle_right.x -= start
        curve.update()
    return 0.0, end - start


def convert(source, destination):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=source, automatic_bone_orientation=False, ignore_leaf_bones=False)
    armatures = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    if not armatures:
        raise RuntimeError("no armature in " + source)
    for obj in list(bpy.context.scene.objects):
        if obj.type not in ("ARMATURE", "EMPTY"):
            bpy.data.objects.remove(obj, do_unlink=True)

    actions = list(bpy.data.actions)
    ranges = [recenter_action(action) for action in actions]
    scene = bpy.context.scene
    scene.frame_start = 0
    scene.frame_end = max(1, math.ceil(max((end for _, end in ranges), default=1)))
    os.makedirs(os.path.dirname(destination), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=destination,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_range=False,
        export_skins=True,
        export_morph=False,
        export_materials="NONE",
        export_yup=True,
        export_def_bones=False,
        export_optimize_animation_size=False,
    )
    return len(armatures), [(action.name, tuple(action.frame_range)) for action in actions], scene.render.fps


def main():
    source_root, output_root = arguments()
    sources = []
    for root, _, filenames in os.walk(source_root):
        for filename in filenames:
            if filename.lower().startswith("as_") and filename.lower().endswith(".fbx"):
                sources.append(os.path.join(root, filename))
    sources.sort(key=str.casefold)
    if not sources:
        raise SystemExit("no AS_*.FBX files found under " + source_root)
    failures = []
    for index, source in enumerate(sources, 1):
        relative = os.path.relpath(source, source_root)
        destination = os.path.join(output_root, os.path.splitext(relative)[0] + ".glb")
        try:
            count, actions, fps = convert(source, destination)
            if index == 1 or index % 25 == 0 or index == len(sources):
                print("[unreal-pack] %d/%d %s armatures=%d fps=%s actions=%s" %
                      (index, len(sources), relative, count, fps, actions), flush=True)
        except Exception as error:
            failures.append((relative, repr(error)))
            print("[unreal-pack] FAILED %s: %s" % (relative, error), flush=True)
            traceback.print_exc()
    print("[unreal-pack] converted=%d failed=%d" % (len(sources) - len(failures), len(failures)), flush=True)
    for relative, error in failures:
        print("[unreal-pack] FAILURE %s: %s" % (relative, error), flush=True)
    if failures:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
