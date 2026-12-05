"""Bake light Adam and Knight GLBs from their shipped originals. Requires numpy, Pillow and meshoptimizer 1.1.1."""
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
BUDGET = {'Hair_undercut': 1400, 'Hair_undercut_Cap': 220, 'Skin_Body': 2200,
          'Skin_Head': 1750, 'Knight_Costume': 2600}


def reduced(g, p, material, shared):
    attr = {key: g.acc(value) for key, value in p['attributes'].items()}
    pos = attr['POSITION']
    faces = g.acc(p['indices']).astype('<u4')
    # Preserve the neck boundary. Include skinning, normals and UVs in edge cost.
    locks = np.array([tuple(v) in shared for v in np.round(pos, 5)], dtype='u1')
    weights = np.zeros((len(pos), len(g.j['skins'][0]['joints'])), dtype='f4')
    for col in range(4):
        weights[np.arange(len(pos)), attr['JOINTS_0'][:, col]] += attr['WEIGHTS_0'][:, col]
    bones = np.argsort(-weights.sum(axis=0), kind='stable')[:24]
    features = np.column_stack([.08 * attr['NORMAL'], .20 * attr['TEXCOORD_0'],
                                .40 * weights[:, bones]]).astype('<f4')
    args = [BUDGET[material], len(pos), faces.size, features.shape[1]]
    result = subprocess.run(['node', HERE / 'simplify.mjs', *map(str, args)],
                            input=faces.tobytes()+pos.tobytes()+features.tobytes()+locks.tobytes(),
                            stdout=subprocess.PIPE, check=True)
    selected, indices = np.unique(np.frombuffer(result.stdout, dtype='<u4'), return_inverse=True)
    assert len(selected) and len(pos) <= 65536
    print(material, len(indices)//3, 'triangles')
    return selected, indices.astype('<u2')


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
    for mesh in j['meshes']:
        points = [set(map(tuple, np.round(g.acc(p['attributes']['POSITION']), 5)))
                  for p in mesh['primitives']]
        shared = set.intersection(*points) if len(points) > 1 else set()
        for p in mesh['primitives']:
            mat = j['materials'][p['material']]['name']
            keep, faces = reduced(g, p, mat, shared)
            attr = p['attributes']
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
    for im in j['images']:
        raw = g.view(im['bufferView'])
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
