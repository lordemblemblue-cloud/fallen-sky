"""Weapon sounds for Game 3D (owner, 2026-12-05: "I want them to sound like something you would hear from actual cut from
daggers, and also something that you would hear if a bow was actually charging up and shooting, and something from a
sword." No 8-bit or chiptune tones).

Every sound is built the way the real one happens, from noise and physical models, never from plain oscillator tones:
  - a swing is air torn by a moving edge: broadband noise through a resonant band-pass whose centre and level follow
    the blade's speed (the Doppler rise and fall as it passes the ear), plus the faint edge whistle (a very narrow
    noise band, still noise);
  - a cut is the edge meeting the target: a sharp contact click, a short shredded-noise "slice" with a wet tail, and
    a body thump; the sword adds the steel ringing (modal synthesis: inharmonic decaying partials of a blade);
  - the bow draw is the limbs bending and the string stretching: stick-slip creaks (dense micro-clicks through the
    wood's body resonances), the arrow sliding on the rest, the leather grip;
  - the release is the string snapping forward (Karplus-Strong plucked string, damped by the archer's arm guard), the
    limbs' thump, and the arrow's short whoosh as it leaves.
A small room reflection is added to all of them so they sit in the world instead of in a vacuum.

Writes public/game3d/audio/<name>.mp3 (44.1 kHz, 192 kb/s; ffmpeg) and a WAV preview set in the out folder.
  python3 tools/game3d/weapon-sounds/synth_weapon_sounds.py [out folder]
Deterministic: the same seed per file gives the same sound.
"""
import os, sys, subprocess, json
import numpy as np
from scipy import signal

SR = 44100
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
pack = os.path.join(root, 'public', 'game3d', 'audio')
out = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else '/tmp/weapon-sounds'
os.makedirs(out, exist_ok=True)


def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def noise(n, rng, colour='white'):
    x = rng.standard_normal(n)
    if colour == 'pink':  # Voss-like: 1/f by filtering white
        b, a = [0.049922035, -0.095993537, 0.050612699, -0.004408786], [1, -2.494956002, 2.017265875, -0.522189400]
        x = signal.lfilter(b, a, x)
    return x / (np.max(np.abs(x)) + 1e-9)


def swept_bandpass(x, centres, q):
    """A band-pass whose centre follows `centres` (Hz, one per sample), in short overlapping blocks."""
    y = np.zeros_like(x); block = 256; win = np.hanning(block * 2)
    zi = None
    for start in range(0, len(x), block):
        f = float(np.clip(centres[min(start, len(centres) - 1)], 60, SR / 2.3))
        bw = f / q
        sos = signal.butter(2, [max(30, f - bw / 2), min(SR / 2.1, f + bw / 2)], btype='band', output='sos', fs=SR)
        seg = x[start:start + block]
        if zi is None or zi.shape[0] != sos.shape[0]: zi = signal.sosfilt_zi(sos) * 0
        ys, zi = signal.sosfilt(sos, seg, zi=zi)
        y[start:start + block] = ys
    return y


def band(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, hi], btype='band', output='sos', fs=SR), x)


def lowpass(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype='low', output='sos', fs=SR), x)


def highpass(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype='high', output='sos', fs=SR), x)


def env_ad(n, attack, decay, curve=3.0):
    """Attack then exponential-ish decay, lengths in seconds."""
    a = max(1, int(attack * SR)); e = np.zeros(n)
    e[:min(a, n)] = np.linspace(0, 1, a)[:n] ** 1.5
    if n > a:
        d = np.arange(n - a) / SR
        e[a:] = np.exp(-d / max(1e-3, decay) * curve / 3)
    return e


def speed_profile(n, peak_at, width, skew=1.0):
    """The blade's speed past the ear: a smooth bell, steeper after the peak when skew > 1."""
    t = np.arange(n) / n
    left = np.exp(-((t - peak_at) / width) ** 2)
    right = np.exp(-((t - peak_at) / (width / skew)) ** 2)
    return np.where(t < peak_at, left, right)


def room(x, rng, size=0.22, mix=0.12, damp=4500):
    """A short, dark room reflection (exponentially decaying filtered noise impulse response)."""
    n = int(size * SR)
    ir = noise(n, rng) * np.exp(-np.arange(n) / SR / (size / 5))
    ir = lowpass(ir, damp); ir[:int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))  # first reflections after 12 ms
    wet = signal.fftconvolve(x, ir)[:len(x) + n]
    wet = np.pad(wet, (0, len(x) + n - len(wet)))
    dry = np.concatenate([x, np.zeros(n)])
    wet = wet / (np.max(np.abs(wet)) + 1e-9) * np.max(np.abs(dry))
    return dry * (1 - mix) + wet * mix


def modal_metal(n, rng, base, partials=(1.0, 2.76, 5.40, 8.93, 13.3), decays=(0.9, 0.6, 0.4, 0.25, 0.15), level=1.0):
    """A struck steel blade: inharmonic modes (a free bar's ratios), each decaying on its own, slightly detuned pairs
    for the shimmer. Not a tone generator: the strike excites a few modes that die away."""
    t = np.arange(n) / SR; y = np.zeros(n)
    for i, (r, d) in enumerate(zip(partials, decays)):
        f = base * r * (1 + rng.uniform(-0.01, 0.01))
        if f > SR / 2.2: continue
        amp = (0.8 ** i) * rng.uniform(0.7, 1.0)
        for det in (1.0, 1.0 + rng.uniform(0.0015, 0.004)):
            y += amp * np.sin(2 * np.pi * f * det * t + rng.uniform(0, 6.28)) * np.exp(-t / d)
    # the strike itself excites the modes with a short noise burst, not a clean start
    y *= 1 - np.exp(-t / 0.0015)
    return y / (np.max(np.abs(y)) + 1e-9) * level


def karplus_string(n, rng, freq, damping=0.995, brightness=0.5):
    """A plucked string (Karplus-Strong), the physical model of a bowstring let go."""
    period = int(SR / freq)
    buf = rng.uniform(-1, 1, period)
    buf = lowpass(buf, 1500 + brightness * 6000, order=1)
    y = np.zeros(n)
    for i in range(n):
        j = i % period
        y[i] = buf[j]
        nxt = buf[(j + 1) % period]
        buf[j] = damping * 0.5 * (buf[j] + nxt)
    return y / (np.max(np.abs(y)) + 1e-9)


def stick_slip(n, rng, density_curve, body=((180, 4), (420, 5), (950, 6)), grain_ms=2.5):
    """Creaking: many tiny stick-slip releases (friction) through the wooden body's resonances."""
    y = np.zeros(n)
    g = int(grain_ms * SR / 1000)
    grain = np.hanning(g) * noise(g, rng)
    i = 0
    while i < n - g:
        d = max(1e-3, float(density_curve[i]))
        step = int(SR / (20 + 380 * d) * rng.uniform(0.5, 1.5))
        y[i:i + g] += grain * rng.uniform(0.3, 1.0) * d
        i += max(8, step)
    out = np.zeros(n)
    for f, q in body:
        out += band(y, f - f / q / 2, f + f / q / 2)
    return out / (np.max(np.abs(out)) + 1e-9)


def finish(x, rng, room_mix=0.1, room_size=0.22, fade_ms=8):
    x = highpass(x, 35)
    x = room(x, rng, size=room_size, mix=room_mix)
    # trim trailing silence
    thresh = np.max(np.abs(x)) * 10 ** (-60 / 20)
    idx = np.where(np.abs(x) > thresh)[0]
    if len(idx): x = x[:min(len(x), idx[-1] + int(0.02 * SR))]
    f = int(fade_ms / 1000 * SR); x[-f:] *= np.linspace(1, 0, f)
    # gentle peak control (soft clip), then -1 dBFS
    x = np.tanh(1.0 * x / (np.max(np.abs(x)) + 1e-9))
    return x / np.max(np.abs(x)) * 10 ** (-1 / 20)


# ---- the sounds -----------------------------------------------------------------------------------------------

def swing(rng, dur, f_lo, f_hi, peak, width, whistle, body_level, skew=1.4):
    n = int(dur * SR)
    speed = speed_profile(n, peak, width, skew)
    centres = f_lo + (f_hi - f_lo) * speed
    air = swept_bandpass(noise(n, rng, 'pink'), centres, q=1.6)
    air *= speed ** 1.6
    # the edge's whistle: a very narrow, moving band of the same noise
    edge = swept_bandpass(noise(n, rng), centres * 1.9, q=14) * speed ** 2.4 * whistle
    # a low "woof" of displaced air for the heavier blades
    woof = lowpass(noise(n, rng, 'pink'), 260) * speed ** 2 * body_level
    return air + edge + woof


def dagger_swing(seed):
    rng = np.random.default_rng(seed)
    dur = rng.uniform(0.2, 0.28)
    x = swing(rng, dur, f_lo=900, f_hi=rng.uniform(3600, 4600), peak=rng.uniform(0.38, 0.48), width=0.16,
              whistle=0.55, body_level=0.15, skew=1.8)
    return finish(x, rng, room_mix=0.08, room_size=0.16)


def sword_swing(seed):
    rng = np.random.default_rng(seed)
    dur = rng.uniform(0.42, 0.55)
    x = swing(rng, dur, f_lo=350, f_hi=rng.uniform(1700, 2300), peak=rng.uniform(0.42, 0.52), width=0.2,
              whistle=0.4, body_level=0.6, skew=1.5)
    return finish(x, rng, room_mix=0.1, room_size=0.22)


def cut(rng, dur, slice_lo, slice_hi, slice_ms, thump_f, thump_level, wet_level, metal=None):
    n = int(dur * SR); t = np.arange(n) / SR
    # contact: a 1-2 ms broadband click
    click = noise(n, rng) * np.exp(-t / 0.0012)
    # the slice: shredded noise, fast attack, short decay, a little roughness (amplitude jitter)
    jitter = 1 + 0.6 * lowpass(noise(n, rng), 120)
    slc = band(noise(n, rng), slice_lo, slice_hi) * env_ad(n, 0.002, slice_ms / 1000) * jitter
    # the body thump: a damped low resonance excited by the hit (filtered noise, not a sine)
    thump = band(noise(n, rng), thump_f * 0.7, thump_f * 1.4) * np.exp(-t / 0.05) * thump_level
    # the wet tail: sparse soft grains, low-passed
    wet = np.zeros(n); g = int(0.004 * SR); gr = np.hanning(g)
    for _ in range(int(14 * wet_level) + 2):
        at = int(rng.uniform(0.01, min(dur - 0.01, 0.13)) * SR)
        wet[at:at + g] += gr * rng.uniform(0.2, 0.7) * np.exp(-at / SR / 0.06)
    wet = lowpass(band(wet * noise(n, rng), 600, 3500), 3000) * wet_level
    x = click * 0.7 + slc + thump + wet
    if metal is not None: x += metal
    return x


def dagger_cut(seed):
    rng = np.random.default_rng(seed)
    x = cut(rng, 0.22, slice_lo=rng.uniform(1800, 2400), slice_hi=rng.uniform(6500, 8500), slice_ms=rng.uniform(28, 40),
            thump_f=rng.uniform(140, 190), thump_level=0.5, wet_level=0.6)
    return finish(x, rng, room_mix=0.07, room_size=0.16)


def sword_cut(seed):
    rng = np.random.default_rng(seed)
    n = int(0.6 * SR); t = np.arange(n) / SR
    ring = modal_metal(n, rng, base=rng.uniform(820, 1150), decays=(0.22, 0.15, 0.1, 0.07, 0.05), level=0.1)
    ring = highpass(ring, 500) * np.exp(-t / 0.18)
    m = int(0.16 * SR)
    shing = np.zeros(n)
    shing[:m] = swept_bandpass(noise(m, rng), np.linspace(7000, 3500, m), q=5) * env_ad(m, 0.003, 0.06) * 0.5
    x = cut(rng, 0.6, slice_lo=rng.uniform(900, 1300), slice_hi=rng.uniform(5000, 6500), slice_ms=rng.uniform(55, 75),
            thump_f=rng.uniform(85, 120), thump_level=0.9, wet_level=0.5, metal=ring + shing)
    return finish(x, rng, room_mix=0.12, room_size=0.28)


def bow_draw(seed):
    rng = np.random.default_rng(seed)
    dur = rng.uniform(0.85, 1.05); n = int(dur * SR); t = np.arange(n) / SR
    pull = np.clip(t / (dur * 0.8), 0, 1)               # how far back the string is
    tension = pull ** 1.6
    creak = stick_slip(n, rng, density_curve=0.15 + 0.85 * tension) * (0.25 + 0.75 * tension)
    # the arrow sliding on the rest and across the fingers: a soft, slowly rising scrape
    scrape = swept_bandpass(noise(n, rng, 'pink'), 1800 + 1400 * pull, q=3) * (0.15 + 0.35 * np.sin(np.pi * np.clip(pull, 0, 1)))
    # fabric and leather (glove, sleeve): low rustle at the start
    rustle = band(noise(n, rng, 'pink'), 300, 2200) * env_ad(n, 0.03, 0.18) * 0.4
    # the string's tension: a faint low hum of the stretched string, coloured noise around its pitch
    hum = band(noise(n, rng), 95, 140) * tension * 0.35
    x = creak * 0.9 + scrape * 0.6 + rustle + hum
    # settle at full draw: the last 20 % holds quieter
    x *= np.where(t < dur * 0.82, 1, np.exp(-(t - dur * 0.82) / 0.08))
    return finish(x, rng, room_mix=0.06, room_size=0.16)


def bow_release(seed):
    rng = np.random.default_rng(seed)
    n = int(0.75 * SR); t = np.arange(n) / SR
    # the string snaps forward: a low plucked string, damped fast (the limbs stop it, the arm guard mutes it)
    string = lowpass(karplus_string(n, rng, freq=rng.uniform(95, 125), damping=0.98, brightness=0.25), 1800) * np.exp(-t / 0.055)
    # the "thwack": the string slapping the limbs/arm guard
    slap = band(noise(n, rng), 600, 5000) * np.exp(-t / 0.006)
    # the limbs' thump through the riser
    thump = band(noise(n, rng), 60, 160) * np.exp(-t / 0.05)
    # the arrow leaving: a short whoosh that falls away (Doppler down)
    m = int(0.34 * SR); speed = speed_profile(m, 0.12, 0.2, skew=0.6)
    centres = 4200 - 2600 * np.linspace(0, 1, m)
    whoosh = np.zeros(n)
    whoosh[int(0.01 * SR):int(0.01 * SR) + m] = swept_bandpass(noise(m, rng, 'pink'), centres, q=2.2) * speed ** 1.4
    x = string * 0.55 + slap * 0.5 + thump * 0.9 + whoosh * 0.75
    return finish(x, rng, room_mix=0.1, room_size=0.24)


def arrow_hit(seed):
    rng = np.random.default_rng(seed)
    n = int(0.4 * SR); t = np.arange(n) / SR
    click = noise(n, rng) * np.exp(-t / 0.0015)
    thunk = band(noise(n, rng), rng.uniform(170, 230), rng.uniform(420, 520)) * np.exp(-t / 0.045)
    # the shaft quivering: a damped low flutter of the wood (amplitude-modulated narrow noise)
    flutter = band(noise(n, rng), 900, 1600) * np.exp(-t / 0.07) * (0.6 + 0.4 * np.sin(2 * np.pi * rng.uniform(28, 36) * t + 2 * lowpass(noise(n, rng), 20))) * 0.15
    x = click * 0.5 + thunk + flutter
    return finish(x, rng, room_mix=0.08, room_size=0.18)


SOUNDS = {
    # key: (file stem, maker, seeds)
    'player_dagger_swing': ('swing-dagger', dagger_swing, [11, 12, 13, 14, 15]),
    'player_sword_swing': ('swing-sword-real', sword_swing, [21, 22, 23, 24, 25]),
    'player_dagger_cut': ('cut-dagger', dagger_cut, [31, 32, 33, 34]),
    'player_sword_cut': ('cut-sword', sword_cut, [41, 42, 43, 44]),
    'player_bow_draw': ('bow-draw', bow_draw, [51, 52, 53]),
    'player_ranged_release': ('bow-release', bow_release, [61, 62, 63, 64]),
    'player_arrow_hit': ('arrow-hit', arrow_hit, [71, 72, 73]),
}

if __name__ == '__main__':
    manifest = {}
    for key, (stem, make, seeds) in SOUNDS.items():
        files = []
        for i, seed in enumerate(seeds, 1):
            x = make(seed)
            name = f'{stem}-{i:02d}'
            wav = os.path.join(out, name + '.wav')
            pcm = (x * 32767).astype(np.int16)
            import wave
            with wave.open(wav, 'wb') as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
            mp3 = os.path.join(pack, name + '.mp3')
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-ar', '44100', '-ac', '1', '-b:a', '192k', mp3], check=True)
            files.append(name + '.mp3')
            print(f'{name}: {len(x) / SR:.2f} s')
        manifest[key] = files
    with open(os.path.join(out, 'weapon-sounds.json'), 'w') as f: json.dump(manifest, f, indent=2)
