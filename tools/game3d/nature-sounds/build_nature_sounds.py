#!/usr/bin/env python3
# Builds the game's nature, thunder and swim sounds from the owner's Epidemic Sound recordings (owner, 2026-12-06:
# "I'll provide some sounds for you ... cut up and mix up together to make different sounds ... be very gentle").
#
#   python3 tools/game3d/nature-sounds/build_nature_sounds.py <folder with the owner's ES_*.mp3 files> [repo root]
#
# Writes (and encodes with ffmpeg; needs numpy and scipy):
#   public/audio/fallen-sky/nature/footsteps.mp3 + footsteps.json   one mono file of short clips and their offsets:
#       "<surface>:walk|run|land" for grass, forest, dirt, gravel, sand, snow, rock, stone, wood (each a shoe's heel
#       from the shoe-on-sand recording with the ground's own sound), and "brush:leaves"
#   public/audio/fallen-sky/nature/{leaves,boughs,rustle}-bed.mp3, stream-{near,far}.mp3 + beds.json   stereo beds
#       (the game crossfades each end to start; beds.json holds their loudness so the game can level them)
#   public/audio/fallen-sky/weather/thunder-{near,far}-{1,2}.mp3
#   public/game3d/audio/water/*.mp3 + water.json   swim strokes, kicks, splashes in and out, underwater: the keys PR
#       #757's audio/waterSounds.mjs plays (no wading steps: the game's own wading sound stays)
# The source files themselves are not kept in the repository (the repository is public; only the cut clips ship).
import numpy as np, scipy.io.wavfile as w, scipy.signal as sg, json, os, subprocess, sys, tempfile
from fractions import Fraction

SR = 48000
UP = sys.argv[1] if len(sys.argv) > 1 else '.'
ROOT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
OUT = tempfile.mkdtemp(prefix='nature-sounds-')
os.makedirs(f'{OUT}/water', exist_ok=True)
rng = np.random.default_rng(20261206)

def source(key):
    key = key.replace('__', '_'); hits = [x for x in os.listdir(UP) if key in x.replace('__', '_') and x.lower().endswith('.mp3')]
    if not hits: sys.exit(f'missing recording: {key} in {UP}')
    return os.path.join(UP, sorted(hits)[0])
def decode(key, channels):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', source(key), '-ac', str(channels), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32)
    return x.copy() if channels == 1 else x.reshape(-1, 2).T.copy()
def mono(key): return decode(key, 1)
def stereo(key): return decode(key, 2)

# ------------------------------------------------------------------------------------------------------------ dsp
def sos(kind, f, order=2): return sg.butter(order, np.array(f) / (SR / 2), kind, output='sos')
def lp(x, f, o=2): return sg.sosfilt(sos('lowpass', f, o), x, axis=-1).astype(np.float32)
def hp(x, f, o=2): return sg.sosfilt(sos('highpass', f, o), x, axis=-1).astype(np.float32)
def peak_eq(x, f, gain_db, q):
    A = 10 ** (gain_db / 40); w0 = 2 * np.pi * f / SR; al = np.sin(w0) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w0), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w0), 1 - al / A]
    return sg.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=-1).astype(np.float32)
def shelf_hi(x, f, gain_db):
    A = 10 ** (gain_db / 40); w0 = 2 * np.pi * f / SR; al = np.sin(w0) / 2 * np.sqrt(2); c = np.cos(w0); s2 = 2 * np.sqrt(A) * al
    b = [A * ((A + 1) + (A - 1) * c + s2), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - s2)]
    a = [(A + 1) - (A - 1) * c + s2, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - s2]
    return sg.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=-1).astype(np.float32)
def pitch(x, r):
    """r > 1 higher and shorter, r < 1 lower and longer (a tape-speed change)."""
    fr = Fraction(1 / r).limit_denominator(48)
    return sg.resample_poly(x, fr.numerator, fr.denominator, axis=-1).astype(np.float32)
def shape(x, attack_ms=2.0, tail=0.45, length_ms=None):
    """A gentle fade in, then a raised-cosine fade over the last `tail` share: nothing ever ends in a click."""
    if length_ms: x = x[..., :int(SR * length_ms / 1000)]
    x = x.copy(); n = x.shape[-1]
    a = max(1, int(SR * attack_ms / 1000)); x[..., :a] *= np.linspace(0, 1, a) ** 1.5
    t = int(n * tail); x[..., n - t:] *= 0.5 * (1 + np.cos(np.linspace(0, np.pi, t)))
    return x
def movavg(v, k):
    """Running mean over k samples, same length (a cumulative sum, not a convolution)."""
    k = max(1, int(k)); c = np.cumsum(np.concatenate([np.zeros(k // 2 + 1), v, np.zeros(k - k // 2)]).astype(np.float64))
    return ((c[k:k + len(v)] - c[:len(v)]) / k).astype(np.float32)
def pad(x, n): return np.pad(x, (0, max(0, n - len(x))))[:max(n, len(x))]
def mix(*layers):
    """(signal, gain dB, delay ms) layers, summed."""
    n = max(len(s) + int(SR * d / 1000) for s, g, d in layers)
    y = np.zeros(n, np.float32)
    for s, g, d in layers:
        o = int(SR * d / 1000); y[o:o + len(s)] += s * 10 ** (g / 20)
    return y
def loud(x, win_ms=150):
    """A step's loudness: the loudest 150 ms (after a 100 Hz high-pass), in dBFS RMS."""
    y = hp(x, 100); k = int(SR * win_ms / 1000)
    e = movavg(y * y, k) if len(y) > k else np.array([np.mean(y * y)])
    return 10 * np.log10(e.max() + 1e-12)
def norm(x, target_db): return (x * 10 ** ((target_db - loud(x)) / 20)).astype(np.float32)
def rms_db(x): return 10 * np.log10(np.mean(np.square(x)) + 1e-12)

# --------------------------------------------------------------------------------------------- cutting the steps
def find_onsets(a, min_gap=0.22, rel=0.18):
    """Footfalls: peaks of the 4 ms envelope (after a 120 Hz high-pass), walked back to where each rise starts."""
    x = sg.sosfiltfilt(sg.butter(2, 120 / (SR / 2), 'high', output='sos'), a); e = np.sqrt(movavg(x * x, int(.004 * SR)))
    pk, _ = sg.find_peaks(e, height=rel * np.percentile(e, 99.5), distance=int(min_gap * SR))
    out = []
    for p in pk:
        s = p
        while s > 0 and e[s] > 0.15 * e[p] and p - s < int(0.06 * SR): s -= 1
        out.append(int(s))
    return out
def cut_steps(n, merge, maxlen):
    a = mono(n); s = find_onsets(a); groups = []
    for t in s:
        if groups and t - groups[-1] < merge * SR: continue
        groups.append(t)
    out = []
    for i, g in enumerate(groups):
        st = max(0, g - int(.004 * SR)); nxt = groups[i + 1] - int(.01 * SR) if i + 1 < len(groups) else len(a)
        x = a[st:min(nxt, st + int(maxlen * SR))].copy()
        e = np.sqrt(movavg(x * x, 240)); last = np.nonzero(e > e.max() * 10 ** (-45 / 20))[0][-1]
        out.append(x[:max(last, int(.08 * SR))])
    return out
def feats(x):
    f, P = sg.welch(x, SR, nperseg=min(2048, len(x)))
    return (f * P).sum() / P.sum(), P[f < 300].sum() / P.sum(), 20 * np.log10(np.abs(x).max() / (np.sqrt((x ** 2).mean()) + 1e-12)), 20 * np.log10(np.abs(x).max() + 1e-12)

sand_file = cut_steps('Footsteps_Human_Sand', .3, .55)
barefoot_file = cut_steps('Footsteps_Human_Barefoot_Sand_Walk_Close', .3, .5)
sprint_file = cut_steps('Footsteps_Human_Sneakers_Sand_Sprint_Distant', .2, .32)
slipper_file = cut_steps('Footsteps_Human_Slippers_Dirt_Walk_Close', .3, .5)

# the shoe's heel: the deep thumps of the shoe-on-sand recording (the "boots or shoes" the owner wants to hear)
boots = []
for x in sand_file:
    c, lo, crest, pk = feats(x)
    if lo >= 0.45 and c < 900 and crest < 27: boots.append(shape(peak_eq(hp(lp(x, 2400), 70), 95, -3.5, 0.7), 1.5, 0.5, 210))
# the shoe's crunch in sand (the lighter steps of the same recording)
shoe_sand = [shape(lp(x, 9000), 2, 0.5, 300) for x in sand_file if feats(x)[0] >= 1100 and feats(x)[2] < 26]
barefoot = [shape(lp(x, 9000), 2, 0.5, 300) for x in barefoot_file if feats(x)[0] >= 1500 and feats(x)[3] < -20]
sprint = [x for x in sprint_file if len(x) > .28 * SR and feats(x)[0] > 1000]
sprint_run = [shape(shelf_hi(hp(x, 70), 3500, 2.0), 1.5, 0.45) for x in sprint]
taps = [shape(hp(x, 1500), 0.8, 0.6, 55) for x in sprint if feats(x)[0] > 3500]  # the shoe's sole on hard ground
slippers = [shape(x, 2, 0.55, 230) for x in slipper_file if feats(x)[2] <= 27 and feats(x)[3] <= -15 and feats(x)[0] <= 3100]
debris_src = mono('Dirt_Sand_Movement_Sand_Slide_Fine_Sand_Debris_Medium_01')[int(2.6 * SR):int(9.8 * SR)]
leaves04 = mono('Vegetation_Tree_Tree_Shaking_Leafs_04')
leaves03 = mono('Vegetation_Tree_Tree_Shaking_Leafs_03')[:int(13.4 * SR)]
print('sources: boots', len(boots), 'shoe-sand', len(shoe_sand), 'barefoot', len(barefoot), 'sprint', len(sprint_run), 'taps', len(taps), 'slippers', len(slippers))

def debris(ms, attack=2, crunchy=True):
    """A slice of fine sand pouring, made into a crunch: random grains accented, then a fast decay."""
    n = int(SR * ms / 1000); o = rng.integers(0, len(debris_src) - n); x = hp(debris_src[o:o + n], 900).copy()
    if crunchy:
        g = np.zeros(n, np.float32)
        for t in rng.integers(0, int(n * .7), 14): g[t:t + 90] += rng.uniform(.5, 1.6) * np.hanning(90)[:len(g[t:t + 90])]
        x = x * (0.35 + g)
    env = np.exp(-np.linspace(0, 5, n)).astype(np.float32)
    return shape(x * env, attack, 0.35)
_busy = {}
def leaf_slice(src, ms, attack, hpf, lo_cut=9000):
    """A short slice of a tree's leaves, from where they are moving (not the quiet stretches)."""
    n = int(SR * ms / 1000); key = (id(src), n)
    if key not in _busy: e = movavg(src * src, n)[:len(src) - n]; _busy[key] = np.nonzero(e > np.percentile(e, 60))[0]
    good = _busy[key]
    o = int(rng.choice(good)); x = lp(hp(src[o:o + n], hpf), lo_cut)
    return shape(x * np.hanning(2 * n)[n:] ** 0.6, attack, 0.5)

def pick(pool, k, i): return pool[(i * 7 + k * 3) % len(pool)]

TARGET = dict(grass=-26, forest=-25, dirt=-29, gravel=-24, sand=-25, snow=-26, rock=-24, stone=-24, wood=-24)
def make_step(surface, i, pace):
    run = pace == 'run'; land = pace == 'land'
    boot = pick(boots, 0, i)
    if land: boot = mix((pitch(boot, .86), 0, 0), (pitch(pick(boots, 5, i), .9), -5, 16))
    elif run: boot = shape(boot, 1.2, 0.55, 170)
    bg = 2 if run else 0
    if surface == 'dirt':
        tex = lp(pitch(pick(slippers, 1, i), .9), 2800)
        y = mix((lp(boot, 1500), -3 + bg, 0), (tex, 0, 3))
    elif surface == 'sand':
        if run: y = mix((pick(sprint_run, 1, i), 0, 0), (lp(boot, 1800), -6, 0), (pick(shoe_sand, 2, i), -9, 6))
        else: y = mix((pick(shoe_sand, 1, i), 0, 2), (pick(barefoot, 2, i), -5, 8), (lp(boot, 1800), -4, 0))
    elif surface == 'grass':
        swish = leaf_slice(leaves04, 170 if run else 220, 14, 1600, 8500)
        y = mix((lp(boot, 1400), 0 + bg, 0), (lp(pick(slippers, 3, i), 1800), -7, 2), (swish, -9 + (3 if run else 0), 12))
    elif surface == 'forest':
        crunch = leaf_slice(leaves03, 160, 4, 1200, 9000)
        y = mix((lp(boot, 1600), 0 + bg, 0), (lp(pick(slippers, 4, i), 5000), -3, 3), (crunch, -7, 6), (debris(90, 2), -18, 10))
    elif surface == 'gravel':
        y = mix((lp(boot, 1600), -2 + bg, 0), (debris(140 if run else 180, 1.5), 0, 3), (shape(pick(shoe_sand, 3, i), 2, .5, 120), -6, 2))
    elif surface == 'snow':
        y = mix((lp(pitch(pick(barefoot, 4, i), .82), 3400), 0, 4), (lp(boot, 1100), -5 + bg, 0))
    elif surface == 'rock':
        y = mix((shape(hp(boot, 90), 1, 0.5, 140), 0 + bg, 0), (pick(taps, 1, i), -6, 1), (debris(70, 1), -15, 4))
    elif surface == 'stone':
        b = shape(hp(boot, 110), 1, 0.5, 115); t = pick(taps, 2, i)
        y = mix((b, 0 + bg, 0), (t, -3, 1), (b, -13, 9), (t, -16, 16), (b, -19, 24))
    elif surface == 'wood':
        b = peak_eq(peak_eq(peak_eq(boot, 170, 7, 5), 310, 5, 5), 620, 3, 4)
        y = mix((shape(lp(b, 3500), 1, 0.5, 230), 0 + bg, 0), (lp(pick(taps, 3, i), 2500), -8, 1))
    if run and surface != 'sand': y = mix((pitch(y, 1.04), 0, 0), (lp(pick(sprint_run, 4, i), 6000), -12, 2))
    if land and surface not in ('rock', 'stone', 'wood'): y = shape(y, 1, 0.5)
    y = shape(lp(y, 12000), 1.0, 0.4, 380 if land else 250 if run else 320)
    t = TARGET[surface] + (3 if land else 0)  # running is louder by the speed alone (the game: speed share 0-1)
    return norm(y, t)

def make_brushes():
    """Brushes of leaves: the sharp shakes of Leafs 03 (and a few from 04's busy stretch)."""
    out = []
    e = np.sqrt(movavg(leaves03 ** 2, 2400))
    pk, _ = sg.find_peaks(e, distance=int(.7 * SR), prominence=e.max() * .12)
    for p in pk[:10]:
        x = leaves03[max(0, p - int(.12 * SR)):p + int(.55 * SR)]
        out.append(norm(shape(hp(lp(x, 10000), 280), 45, 0.55), -24))
    for o in (26.0, 29.5, 33.0):
        x = leaves04[int(o * SR):int((o + .6) * SR)]
        out.append(norm(shape(hp(lp(x, 10000), 280), 60, 0.55), -25))
    return out

# -------------------------------------------------------------------------------------------- the footstep sprite
SURFACES = ['grass', 'forest', 'dirt', 'gravel', 'sand', 'snow', 'rock', 'stone', 'wood']
bank = {}
for s in SURFACES:
    for pace, count in (('walk', 6), ('run', 6), ('land', 3)):
        bank[f'{s}:{pace}'] = [make_step(s, i, pace) for i in range(count)]
bank['brush:leaves'] = make_brushes()
# one scale for the whole bank: the loudest clip peaks at -1 dBFS, every relative level kept
top = max(20 * np.log10(np.abs(c).max()) for clips in bank.values() for c in clips)
bank = {k: [(c * 10 ** ((-1 - top) / 20)).astype(np.float32) for c in clips] for k, clips in bank.items()}
gap = int(.08 * SR); sprite = [np.zeros(gap, np.float32)]; at = gap; index = {}
worst = -99
for k, clips in bank.items():
    index[k] = []
    for c in clips:
        worst = max(worst, 20 * np.log10(np.abs(c).max() + 1e-9))
        index[k].append([round(at / SR, 5), round(len(c) / SR, 5)]); sprite += [c, np.zeros(gap, np.float32)]; at += len(c) + gap
sprite = np.concatenate(sprite)
print('sprite', round(len(sprite) / SR, 1), 's, loudest clip peak', round(worst, 1), 'dBFS')
w.write(f'{OUT}/footsteps.wav', SR, sprite)
json.dump({'sampleRate': SR, 'clips': index, 'source': 'Epidemic Sound recordings supplied by the owner, cut and mixed by scripts (2026-12-06)'}, open(f'{OUT}/footsteps.json', 'w'), indent=0)
print({k: len(v) for k, v in index.items()})
for k in ('grass:walk', 'dirt:walk', 'sand:walk', 'sand:run', 'rock:walk', 'wood:land'):
    print(k, [round(20 * np.log10(np.abs(c).max()), 1) for c in bank[k]])

# ------------------------------------------------------------------------------------------------------- the beds
def agc(x, win_s=3.0, limit_db=6):
    """Slowly evens out a bed's loudness (its swells stay, only flattened), so a loop never jumps."""
    m = x.mean(0); k = int(win_s * SR); e = np.sqrt(movavg(m * m, k) + 1e-10)
    ref = np.median(e); g = np.clip(ref / e, 10 ** (-limit_db / 20), 10 ** (limit_db / 20))
    return (x * g).astype(np.float32)
from scipy.ndimage import minimum_filter1d
def limit(x, ceiling_db=-1.0):
    """A gentle peak limiter: the rare snap of a branch is held under the ceiling, the texture is untouched."""
    thr = 10 ** (ceiling_db / 20); m = np.abs(x).max(0) if x.ndim > 1 else np.abs(x)
    g = np.minimum(1.0, thr / (m + 1e-9)); g = minimum_filter1d(g, int(.004 * SR)); g = movavg(g, int(.003 * SR))
    return (x * np.minimum(g, 1.0)).astype(np.float32)
BEDS = {}
def bed(name, x, target_db):
    x = limit(x * 10 ** ((target_db - rms_db(x)) / 20))
    BEDS[name] = {'seconds': round(x.shape[1] / SR, 3), 'rmsDb': round(float(rms_db(x)), 2)}
    w.write(f'{OUT}/{name}.wav', SR, x.T.astype(np.float32)); print(name, round(x.shape[1] / SR, 1), 's, peak', round(20 * np.log10(np.abs(x).max()), 1))
L4 = stereo('Tree_Shaking_Leafs_04'); L3 = stereo('Tree_Shaking_Leafs_03')[:, :int(13.4 * SR)]
bed('leaves-bed', agc(lp(hp(L4[:, int(14 * SR):int(54 * SR)], 140), 11000), 4, 5), -27)
bed('boughs-bed', agc(hp(lp(pitch(L3, .72), 1500), 50), 3, 6), -28)
bed('rustle-bed', agc(lp(hp(L3, 650), 10000), 2, 6), -26)
bed('stream-near', hp(stereo('Small_Mountain_Stream__Very_Close')[:, int(2 * SR):int(32 * SR)], 60), -24)
bed('stream-far', hp(stereo('Small_Mountain_Stream_-_Epidemic')[:, int(2 * SR):int(32 * SR)], 60), -27)
json.dump({'beds': BEDS, 'crossfadeSeconds': 2.5}, open(f'{OUT}/beds.json', 'w'), indent=1)

# --------------------------------------------------------------------------------------------------------- thunder
def clip_st(x, a, b, fade_in=.004, tail=.35):
    y = x[:, int(a * SR):int(b * SR)].copy(); n = y.shape[1]; f = int(fade_in * SR); y[:, :f] *= np.linspace(0, 1, f)
    t = int(n * tail); y[:, n - t:] *= 0.5 * (1 + np.cos(np.linspace(0, np.pi, t))); return y
def peak_norm(x, db): return (x * 10 ** (db / 20) / np.abs(x).max()).astype(np.float32)
thunder = {
    'thunder-near-1': peak_norm(clip_st(stereo('Thunder_Clap__Heavy_Impact'), 0, 6.3), -1.5),
    'thunder-near-2': peak_norm(clip_st(stereo('Loud_Clap_Lightning_Strike'), 0, 9.5), -1.5),
    'thunder-far-1': peak_norm(clip_st(stereo('Interior_Perspective_03'), .55, 10.9, .3), -3),
    'thunder-far-2': peak_norm(clip_st(stereo('Interior_Perspective_04'), .55, 11.7, .3), -3),
}
for k, x in thunder.items(): w.write(f'{OUT}/{k}.wav', SR, x.T)

# ---------------------------------------------------------------- water clips for PR #757's water.json (no wading steps)
P = stereo('Water_Paddling_Splash'); B1 = stereo('Butterfly_Stroke__Water_Splash_01'); B3 = stereo('Butterfly_Stroke__Water_Splash_03')
U = stereo('Underwater__Water_Flow_03')
pm = P.mean(0); pe = np.sqrt(movavg(pm * pm, 2400))
spl = sg.find_peaks(pe, distance=int(3 * SR), height=pe.max() * .15)[0]
starts = [int(np.nonzero(pe[max(0, p - SR):p] < pe[p] * .05)[0][-1] + max(0, p - SR)) if np.any(pe[max(0, p - SR):p] < pe[p] * .05) else max(0, p - int(.15 * SR)) for p in spl]
water = {}
def wclip(x, a, length, fade_in=.004, tail=.45): return clip_st(x, a / SR if isinstance(a, (int, np.integer)) else a, (a / SR if isinstance(a, (int, np.integer)) else a) + length, fade_in, tail)
water['water_enter'] = [peak_norm(wclip(P, s, 1.6), -2) for s in starts[:3]]
water['water_enter_soft'] = [peak_norm(lp(wclip(P, s, 1.2, .03), 3000), -8) for s in starts[3:5]]
water['water_land'] = [peak_norm(wclip(P, s, .8), -3) for s in starts[1:3]]
water['water_exit'] = [peak_norm(hp(wclip(P, s + int(.5 * SR), 1.6, .08), 400), -9) for s in starts[4:6]]
bm = B3.mean(0); be = np.sqrt(movavg(bm * bm, 2400))
strokes = sg.find_peaks(be, distance=int(.9 * SR), prominence=be.max() * .1)[0]
water['water_swim_stroke'] = [peak_norm(wclip(B3, max(0, s - int(.18 * SR)), 1.05, .02), -5) for s in strokes[2:7]]
water['water_swim_kick'] = [peak_norm(hp(wclip(B1, int(o * SR), .75, .03), 350), -9) for o in (2.2, 4.6, 7.1)]
water['water_surface'] = [peak_norm(wclip(B1, int(o * SR), 1.0, .01), -6) for o in (1.1, 5.6)]
water['water_dive'] = [peak_norm(mix_st, -6) for mix_st in [np.concatenate([lp(wclip(P, s, .5, .004, .2), 4000), np.zeros((2, 0), np.float32)], 1) + lp(wclip(U, 10 + k * 7.0, .5, .1, .5), 1500) * 0.6 for k, s in enumerate(starts[:2])]]
water['water_underwater'] = [peak_norm(wclip(U, 20.0, 8.0, .3, .2), -10)]
water['water_tread'] = [peak_norm(lp(wclip(B1, 3.0, 4.0, .3, .2), 2500), -16)]
gains = dict(water_enter=.9, water_enter_soft=.7, water_land=.85, water_exit=.7, water_swim_stroke=.7, water_swim_kick=.55, water_surface=.75, water_dive=.7, water_underwater=.55, water_tread=.45)
manifest = {'source': "the owner's Epidemic Sound recordings, cut by Claude (PR #758); no wading steps (the game's own play)", 'sounds': {}}
for k, clips in water.items():
    files = []
    for i, c in enumerate(clips):
        fn = f'{k}.mp3' if i == 0 else f'{k}-{i + 1}.mp3'; w.write(f'{OUT}/water/{fn[:-4]}.wav', SR, c.T.astype(np.float32)); files.append(fn)
    manifest['sounds'][k] = {'files': files, 'gain': gains[k], **({'loop': True} if k in ('water_underwater', 'water_tread') else {})}
json.dump(manifest, open(f'{OUT}/water/water.json', 'w'), indent=2)
print('water:', {k: len(v) for k, v in water.items()}, 'splashes found', len(starts), 'strokes found', len(strokes))

# ------------------------------------------------------------------------------------------------- encode into the repo
def encode(src, dst, channels):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-c:a', 'libmp3lame', '-b:a', '112k', '-ar', str(SR), '-ac', str(channels), dst], check=True)
nature = os.path.join(ROOT, 'public', 'audio', 'fallen-sky', 'nature'); weather = os.path.join(ROOT, 'public', 'audio', 'fallen-sky', 'weather')
water_dir = os.path.join(ROOT, 'public', 'game3d', 'audio', 'water')
encode(f'{OUT}/footsteps.wav', f'{nature}/footsteps.mp3', 1)
for b in ('leaves-bed', 'boughs-bed', 'rustle-bed', 'stream-near', 'stream-far'): encode(f'{OUT}/{b}.wav', f'{nature}/{b}.mp3', 2)
for t in thunder: encode(f'{OUT}/{t}.wav', f'{weather}/{t}.mp3', 2)
for k, clips in water.items():
    for i in range(len(clips)):
        n = k if i == 0 else f'{k}-{i + 1}'; encode(f'{OUT}/water/{n}.wav', f'{water_dir}/{n}.mp3', 2)
for f, d in (('footsteps.json', nature), ('beds.json', nature)): open(os.path.join(d, f), 'w').write(open(f'{OUT}/{f}').read())
open(os.path.join(water_dir, 'water.json'), 'w').write(open(f'{OUT}/water/water.json').read())
print('written to', os.path.abspath(nature), os.path.abspath(weather), os.path.abspath(water_dir))
