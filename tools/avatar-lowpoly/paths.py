# Repo-relative paths shared by the low-poly character scripts (run from anywhere).
import os
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
FUSED = os.path.join(REPO, 'public', 'models', 'characters', 'fused')
EVE_HIGH = os.path.join(FUSED, 'Female_Fused_v2.glb')
EVE_LOW = os.path.join(FUSED, 'Female_Fused_v2_low.glb')
EVE_SOURCE = os.path.join(HERE, 'source', 'eve_lowpoly_tripo.fbx')
KNIGHT_SOURCE = os.path.join(HERE, 'source', 'knight_tripo.glb')
KNIGHT_OUT = os.path.join(FUSED, 'armor', 'knight')
TEMPLATE_PIECE = os.path.join(FUSED, 'armor', 'nightscale', 'female_chest.glb')
WORK = os.path.join(HERE, 'work')   # intermediate files (git-ignored by the README's instruction)
os.makedirs(WORK, exist_ok=True)
