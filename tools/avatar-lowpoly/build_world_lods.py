"""Bake light Adam and Knight GLBs from their shipped originals. Requires numpy, scipy, Pillow and meshoptimizer 1.1.1."""
import base64
import copy
import io
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

from gltfio import GLB, Writer, CT

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / 'public/models/characters/fused'
BUDGET = {'Hair_undercut': 1640, 'Hair_undercut_Cap': 1126, 'Skin_Body': 2200,
          'Skin_Head': 1750, 'Knight_Costume': 2600}


def reduced(g, p, material, shared):
    attr = {key: g.acc(value) for key, value in p['attributes'].items()}
    pos = attr['POSITION']
    faces = g.acc(p['indices']).astype('<u4')
    # Preserve the neck boundary. Include skinning, normals and UVs in edge cost.
    locks = np.array([tuple(v) in shared for v in np.round(pos, 5)], dtype='u1')
    if material == 'Skin_Head':
        locks[pos[:, 1] < .90] = 1
    weights = np.zeros((len(pos), len(g.j['skins'][0]['joints'])), dtype='f4')
    for col in range(4):
        weights[np.arange(len(pos)), attr['JOINTS_0'][:, col]] += attr['WEIGHTS_0'][:, col]
    bones = np.argsort(-weights.sum(axis=0), kind='stable')[:24]
    uv_cost = 0 if material == 'Skin_Body' else .20
    features = np.column_stack([.08 * attr['NORMAL'], uv_cost * attr['TEXCOORD_0'],
                                .40 * weights[:, bones]]).astype('<f4')
    args = [BUDGET[material], len(pos), faces.size, features.shape[1],
            int(material in ('Skin_Body', 'Hair_undercut'))]
    result = subprocess.run(['node', HERE / 'simplify.mjs', *map(str, args)],
                            input=faces.tobytes()+pos.tobytes()+features.tobytes()+locks.tobytes(),
                            stdout=subprocess.PIPE, check=True)
    selected, indices = np.unique(np.frombuffer(result.stdout, dtype='<u4'), return_inverse=True)
    assert len(selected) and len(pos) <= 65536
    print(material, len(indices)//3, 'triangles')
    return selected, indices.astype('<u2')


def bake_skin(g, p, vertices, texture):
    """Adam's original torso UVs are split nearly per face. Bake a padded atlas
    from nearby points on the original surface instead of spanning unrelated UV islands.
    """
    from scipy.spatial import cKDTree
    pos = g.acc(p['attributes']['POSITION'])
    normal = g.acc(p['attributes']['NORMAL'])
    surface = np.column_stack((pos, normal * .002))
    uv = g.acc(p['attributes']['TEXCOORD_0'])
    high = g.acc(p['indices']).reshape(-1, 3)
    rgb = np.asarray(Image.open(io.BytesIO(texture)).convert('RGB'))
    # Sample in the interior of each source face to avoid atlas gutters.
    bary = np.array([[x, y, 10-x-y] for x in range(11) for y in range(11-x)], dtype='f4')
    bary = (bary + .35) / 11.05
    tree = cKDTree((bary @ surface[high]).reshape(-1, 6))
    pixels = np.clip((bary @ uv[high]).reshape(-1, 2), 0, .999999)
    u, v = (pixels * rgb.shape[1::-1]).astype(int).T
    colors = rgb[v, u]
    low = vertices.reshape(-1, 3)
    side = int(np.ceil(np.sqrt(len(low))))
    step = 1024 // side
    pad = 3
    edge = step - 2*pad - 1
    u, v = np.meshgrid(*[np.clip((np.arange(step)-pad)/edge, 0, 1)]*2)
    bary = np.stack([np.maximum(1-u-v, 0), u, v], axis=-1).reshape(-1, 3)
    bary /= bary.sum(axis=1, keepdims=True)
    tex = np.empty((1024, 1024, 3), dtype='u1')
    tex[:] = colors.mean(0)
    uv = np.empty((len(low), 3, 2), dtype='<f4')
    corners = np.array([[0, 0], [edge, 0], [0, edge]])
    for start in range(0, len(low), 64):
        points = bary @ surface[low[start:start+64]]
        distances, ids = tree.query(points, k=3, workers=4)
        weights = 1 / (1e-5 + distances)
        values = (colors[ids] * weights[..., None]).sum(-2) / weights.sum(-1, keepdims=True)
        for i, tile in enumerate(values, start):
            x, y = step*(i % side), step*(i // side)
            tex[y:y+step, x:x+step] = tile.reshape(step, step, 3)
            uv[i] = (corners + [x, y] + pad + .5) / 1024
    buf = io.BytesIO()
    Image.fromarray(tex).save(buf, 'JPEG', quality=92, subsampling=0)
    return uv.reshape(-1, 2), buf.getvalue()


def subset_target(g, w, index, keep):
    old = g.j['accessors'][index]
    values = g.acc(index)
    if 'sparse' in old:
        sparse = old['sparse']
        keys, delta = sparse['indices'], sparse['values']
        rows = np.frombuffer(g.view(keys['bufferView']), CT[keys['componentType']],
                             sparse['count'], keys.get('byteOffset', 0))
        values[rows] = np.frombuffer(g.view(delta['bufferView']), '<f4',
                                     len(rows)*3, delta.get('byteOffset', 0)).reshape(-1, 3)
    values = values[keep]
    active = np.flatnonzero(values.any(axis=1)).astype('<u2')
    if not len(active):
        active = np.zeros(1, dtype='<u2')
    w.j['accessors'][index] = {
        'count': len(values), 'componentType': 5126, 'type': 'VEC3',
        'min': values.min(0).tolist(), 'max': values.max(0).tolist(),
        'sparse': {'count': len(active),
                   'indices': {'bufferView': w.add(active.tobytes()), 'componentType': 5123},
                   'values': {'bufferView': w.add(values[active].tobytes())}}}


def build(name):
    g = GLB(ROOT / (name + '.glb'))
    j = copy.deepcopy(g.j)
    w = Writer(j)
    changed = set()
    baked = {}
    for mesh in j['meshes']:
        points = [set(map(tuple, np.round(g.acc(p['attributes']['POSITION']), 5)))
                  for p in mesh['primitives']]
        shared = set.intersection(*points) if len(points) > 1 else set()
        for p in mesh['primitives']:
            mat = j['materials'][p['material']]['name']
            keep, faces = reduced(g, p, mat, shared)
            attr = p['attributes']
            if mat == 'Skin_Body':
                keep = keep[faces]
                faces = np.arange(len(keep), dtype='<u2')
                color = j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']
                image_id = j['textures'][color['index']]['source']
                src = g.view(j['images'][image_id]['bufferView'])
                torso_uv, baked[image_id] = bake_skin(g, p, keep, src)
            if name == 'Male_Fused_v2':
                p.setdefault('extras', {})['low_poly_source'] = {
                    'count': j['accessors'][attr['POSITION']]['count'],
                    'map': base64.b64encode(keep.astype('<u2').tobytes()).decode()}
            for key, index in [*attr.items(), ('indices', p['indices'])]:
                assert index not in changed
                changed.add(index)
                a = j['accessors'][index]
                assert not a.get('normalized')
                if key == 'indices':
                    values = faces[:, None]
                    a['componentType'] = 5123
                elif mat == 'Skin_Body' and key == 'TEXCOORD_0':
                    values = torso_uv
                else:
                    values = g.acc(index)[keep]
                a.pop('byteOffset', None)
                a.update(bufferView=w.add(values.tobytes(), 34963 if key=='indices' else 34962),
                         count=len(values))
                if 'min' in a or key == 'POSITION':
                    a.update(min=values.min(0).tolist(), max=values.max(0).tolist())
            for target in p.get('targets', []):
                for index in target.values():
                    changed.add(index)
                    subset_target(g, w, index, keep)
    # Preserve all animation and bind-matrix bytes and all accessor IDs.
    views = {}
    for index, a in enumerate(j['accessors']):
        if index in changed:
            continue
        source = a['bufferView']
        if source not in views:
            views[source] = w.add(g.view(source))
            if 'byteStride' in g.bvs[source]:
                j['bufferViews'][-1]['byteStride'] = g.bvs[source]['byteStride']
        a['bufferView'] = views[source]
    for i, im in enumerate(j['images']):
        raw = baked.get(i) or g.view(im['bufferView'])
        image = Image.open(io.BytesIO(raw))
        if max(image.size) > 1024:
            assert im['mimeType'] == 'image/jpeg'
            image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            image.save(output, 'JPEG', quality=86, optimize=True)
            raw = output.getvalue()
        im['bufferView'] = w.add(raw)
    j['extras']['lowPoly'] = {'source': name + '.glb', 'builtBy': 'tools/avatar-lowpoly/build_world_lods.py'}
    w.save(ROOT / (name + '_low.glb'))


if __name__ == '__main__':
    for name in ('Male_Fused_v2', 'costumes/Knight_Female', 'costumes/Knight_Male'):
        build(name)
