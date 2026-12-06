"""Weapon sounds from the owner's own recordings (owner, 2026-12-05: the code-generated sword, dagger and bow sounds
"are horrible"; answer: use my recordings).

Every file here is cut from the owner's recordings already in the default sound pack (public/game3d/audio): the sword
swing ("Sword attack sound.mp3"), the fifteen attack whooshes ("break up for different sound for attack or reuse to
make new ones.mp3"), the blade impact ("Use for sword attack or use to make a new sound.mp3") and the 3-hit combo
("3 hit combo.mp3"). Nothing is synthesized. Per weapon:
  - sword: the full sword swings and the mid-register whooshes as they are (no new files); its cuts are the blade
    impacts and the heavier combo hit with their slow lead-in shortened, so the hit lands with the blow;
  - daggers: the high, sharp whooshes played faster (a smaller blade moving quicker: higher and shorter) and the
    lighter impacts, faster and with shorter tails, a little quieter;
  - bow: the release is the sharpest whoosh much faster and very short (the arrow leaving); the arrow hit is a combo
    hit slower and short (a duller thud). There is no recording of a bow being drawn, so the draw has no sound until
    the owner adds one (the admin sound manager's "Bow Draw (Charge)").

Each output is levelled to sit with the pack's own files (their max momentary loudness measures -18 to -20 LUFS with
this script's measure: -18.5 here, plus the weapon's offset; peak at most -1 dBFS), mono 44.1 kHz MP3 at 96 kb/s, and
recorded in public/game3d/audio/manifest.json.
  python3 tools/game3d/weapon-sounds/derive_owner_weapon_sounds.py
Deterministic: the same inputs give the same files.
"""
import hashlib, json, os, re, subprocess
import numpy as np

SR = 44100
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
pack = os.path.join(root, 'public', 'game3d', 'audio')
manifest_path = os.path.join(pack, 'manifest.json')
TARGET_LUFS = -18.5  # the pack's own swings and impacts measure -18 to -20 here
PEAK_DB = -1.0

# out file, key, pack file it is cut from, rate (pitch and speed together), lead trim, max seconds, gain offset dB, use
DERIVED = [
    ('cut-sword-01.mp3', 'player_sword_cut', 'impact-blade-01.mp3', 1.00, True, 0.55, 0.5,
     'Sword cut: the owner\'s blade impact, lead-in shortened so the hit lands with the blow.'),
    ('cut-sword-02.mp3', 'player_sword_cut', 'impact-blade-02.mp3', 0.97, True, 0.45, 0.5,
     'Sword cut: the owner\'s lighter blade impact, a touch lower and heavier, lead-in shortened.'),
    ('cut-sword-03.mp3', 'player_sword_cut', 'impact-slash-01.mp3', 0.94, True, 0.45, 0.5,
     'Sword cut: hit 1 of the owner\'s 3-hit combo, lower and heavier, lead-in shortened.'),
    ('swing-dagger-01.mp3', 'player_dagger_swing', 'swing-whoosh-01.mp3', 1.14, False, 0.24, -1.5,
     'Dagger swing: the owner\'s high whoosh (hit 1 of 15), faster and shorter.'),
    ('swing-dagger-02.mp3', 'player_dagger_swing', 'swing-whoosh-02.mp3', 1.16, False, 0.22, -1.5,
     'Dagger swing: the owner\'s sharpest whoosh (hit 3 of 15), faster and shorter.'),
    ('swing-dagger-03.mp3', 'player_dagger_swing', 'swing-whoosh-03.mp3', 1.14, False, 0.24, -1.5,
     'Dagger swing: the owner\'s high whoosh (hit 5 of 15), faster and shorter.'),
    ('swing-dagger-04.mp3', 'player_dagger_swing', 'swing-whoosh-02.mp3', 1.24, False, 0.20, -1.5,
     'Dagger swing: the owner\'s sharpest whoosh, quickest variant.'),
    ('cut-dagger-01.mp3', 'player_dagger_cut', 'impact-slash-02.mp3', 1.06, True, 0.30, -1.0,
     'Dagger cut: hit 2 of the owner\'s 3-hit combo, quicker, short tail.'),
    ('cut-dagger-02.mp3', 'player_dagger_cut', 'impact-blade-02.mp3', 1.12, True, 0.30, -1.0,
     'Dagger cut: the owner\'s lighter blade impact, quicker and higher, short tail.'),
    ('cut-dagger-03.mp3', 'player_dagger_cut', 'impact-slash-01.mp3', 1.12, True, 0.30, -1.0,
     'Dagger cut: hit 1 of the owner\'s 3-hit combo, quicker and higher, short tail.'),
    ('bow-release-01.mp3', 'player_ranged_release', 'swing-whoosh-02.mp3', 1.35, False, 0.15, -2.5,
     'Bow release: the owner\'s sharpest whoosh, much faster and very short (the arrow leaving the string).'),
    ('bow-release-02.mp3', 'player_ranged_release', 'swing-whoosh-01.mp3', 1.40, False, 0.15, -2.5,
     'Bow release: the owner\'s high whoosh (hit 1 of 15), much faster and very short.'),
    ('bow-release-03.mp3', 'player_ranged_release', 'swing-whoosh-03.mp3', 1.35, False, 0.15, -2.5,
     'Bow release: the owner\'s high whoosh (hit 5 of 15), much faster and very short.'),
    ('arrow-hit-01.mp3', 'player_arrow_hit', 'impact-slash-01.mp3', 0.90, True, 0.28, -1.0,
     'Arrow hit: hit 1 of the owner\'s 3-hit combo, slower (a duller thud), short.'),
    ('arrow-hit-02.mp3', 'player_arrow_hit', 'impact-slash-02.mp3', 0.88, True, 0.26, -1.0,
     'Arrow hit: hit 2 of the owner\'s 3-hit combo, slower, short.'),
    ('arrow-hit-03.mp3', 'player_arrow_hit', 'impact-blade-02.mp3', 0.86, True, 0.26, -1.0,
     'Arrow hit: the owner\'s lighter blade impact, slower, short.'),
]
# Existing pack files the new keys use as they are (the owner's recordings, cut when the pack was built).
AS_IS = {
    'player_sword_swing': ['swing-sword-01.mp3', 'swing-sword-02.mp3', 'swing-whoosh-04.mp3', 'swing-whoosh-05.mp3'],
}
# The generic melee swing (fan, fists, any weapon without its own set): the pack's set before 2026-12-05.
MELEE = ['swing-sword-01.mp3', 'swing-sword-02.mp3', 'swing-whoosh-01.mp3', 'swing-whoosh-02.mp3',
         'swing-whoosh-03.mp3', 'swing-whoosh-04.mp3', 'swing-whoosh-05.mp3']
# The code-generated files of 2026-12-05 that are gone (no key uses them).
RETIRED = ['swing-sword-real-01.mp3', 'swing-sword-real-02.mp3', 'swing-sword-real-03.mp3', 'swing-sword-real-04.mp3',
           'swing-sword-real-05.mp3', 'swing-dagger-05.mp3', 'cut-sword-04.mp3', 'cut-dagger-04.mp3',
           'bow-draw-01.mp3', 'bow-draw-02.mp3', 'bow-draw-03.mp3', 'bow-release-04.mp3']


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def decode(path, rate=1.0):
    """Mono float32 at 44.1 kHz; `rate` > 1 plays it faster and higher (resampled, like a tape sped up)."""
    af = f'asetrate={SR * rate:.3f},aresample={SR}' if rate != 1.0 else f'aresample={SR}'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-af', af, '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def lead_trim(x):
    """Start 35 ms before the envelope first comes within 12 dB of its peak (the slow lead-in of an impact)."""
    frame = int(0.005 * SR)
    env = np.array([np.sqrt(np.mean(x[i:i + frame] ** 2)) for i in range(0, len(x) - frame, frame)])
    if not len(env):
        return x
    first = int(np.argmax(env >= env.max() * 10 ** (-12 / 20)))
    start = max(0, first * frame - int(0.035 * SR))
    return x[start:]


def fade(x, fade_in_ms=3.0, fade_out_ms=50.0):
    y = x.copy()
    n_in, n_out = min(len(y), int(fade_in_ms / 1000 * SR)), min(len(y), int(fade_out_ms / 1000 * SR))
    if n_in: y[:n_in] *= np.linspace(0, 1, n_in)
    if n_out: y[-n_out:] *= np.linspace(1, 0, n_out) ** 1.5
    return y


def write_wav_and_measure(x, path):
    """Write a float WAV and return ffmpeg's max momentary loudness (LUFS, BS.1770, 400 ms)."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', path],
                   input=x.astype(np.float32).tobytes(), check=True)
    # pad with silence so even a short sound gets momentary readings
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'apad=pad_dur=0.5,ebur128', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    vals = [float(v) for v in re.findall(r'M:\s*(-?\d+(?:\.\d+)?)', log)]
    return max(vals) if vals else -70.0


def build(entry, tmp):
    out, key, src, rate, trim, max_s, offset, use = entry
    x = decode(os.path.join(pack, src), rate)
    if trim:
        x = lead_trim(x)
    x = x[:int(max_s * SR)]
    x = fade(x, 3.0, min(60.0, max_s * 1000 * 0.3))
    wav = os.path.join(tmp, out.replace('.mp3', '.wav'))
    before = write_wav_and_measure(x, wav)
    gain = TARGET_LUFS + offset - before
    y = x * 10 ** (gain / 20)
    peak = np.max(np.abs(y)) + 1e-12
    limit = 10 ** (PEAK_DB / 20)
    limiter_db = 0.0
    if peak > limit:
        limiter_db = 20 * np.log10(limit / peak)
        y = y * (limit / peak)
    after = write_wav_and_measure(y, wav)
    mp3 = os.path.join(pack, out)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', str(SR), '-c:a', 'libmp3lame',
                    '-b:a', '96k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '1', mp3], check=True)
    dec = decode(mp3)
    peak_out, gain, limiter_db, before, after = (float(v) for v in (20 * np.log10(np.max(np.abs(dec)) + 1e-12), gain, limiter_db, before, after))
    return {
        'id': out[:-4], 'file': out, 'keys': [key], 'kind': 'oneshot', 'use': use,
        'source': {'packFile': src, 'packSha256': sha256(os.path.join(pack, src)),
                   'ownerRecording': owner_source.get(src)},
        'processing': {'rate': rate, 'leadTrim': bool(trim), 'maxSeconds': max_s, 'fadeInMs': 3.0,
                       'targetLufs': TARGET_LUFS + offset, 'gainDb': round(gain, 2), 'limiterDb': round(limiter_db, 2),
                       'measuredLufsBefore': round(before, 2), 'tool': 'tools/game3d/weapon-sounds/derive_owner_weapon_sounds.py'},
        'output': {'sampleRate': SR, 'channels': 1, 'bitrate': 96000, 'seconds': round(len(dec) / SR, 4),
                   'bytes': os.path.getsize(mp3), 'sha256': sha256(mp3), 'loudnessLufs': round(after, 2),
                   'peakDbfs': round(peak_out, 2)},
    }


manifest = json.load(open(manifest_path))
owner_source = {f['file']: (f.get('source') or {}).get('file') for f in manifest['files'] if isinstance(f.get('source'), dict)}
tmp = '/tmp/derive-owner-weapon-sounds'
os.makedirs(tmp, exist_ok=True)
entries = [build(e, tmp) for e in DERIVED]

keys = manifest['keys']
keys['player_melee_swing'] = MELEE
for k, files in AS_IS.items():
    keys[k] = files
for k in ['player_sword_cut', 'player_dagger_swing', 'player_dagger_cut', 'player_ranged_release', 'player_arrow_hit']:
    keys[k] = [e['file'] for e in entries if e['keys'][0] == k]
keys.pop('player_bow_draw', None)

derived_files = {e['file'] for e in entries}
files = [f for f in manifest['files'] if f['file'] not in derived_files and f['file'] not in RETIRED]
for f in files:  # the as-is pack files: list every key that uses them
    f['keys'] = sorted({k for k, v in keys.items() if f['file'] in v})
manifest['files'] = files + entries
manifest['weaponSounds'] = ('2026-12-05: the sword, dagger and bow sounds are cut from the owner\'s recordings '
                            '(derive_owner_weapon_sounds.py); no bow-draw recording exists yet, so the draw is silent.')
text = json.dumps(manifest, indent=2) + '\n'  # serialise first: a failure must not leave half a manifest
with open(manifest_path, 'w') as fh:
    fh.write(text)
for f in RETIRED:
    p = os.path.join(pack, f)
    if os.path.exists(p):
        os.remove(p)
for e in entries:
    print(f"{e['file']:20} {e['output']['seconds']:.3f}s {e['output']['loudnessLufs']:6.2f} LUFS peak {e['output']['peakDbfs']:6.2f} dBFS  <- {e['source']['packFile']} x{e['processing']['rate']}")
