"""The wax seal giving way: a short, dry crack the moment a recipient taps it.

Not a paper sound: sealing wax is brittle. One sharp snap (the stamped disc
shearing off the envelope), a clipped low "tok" for the thickness of the wax,
then a few tiny crumbles as the broken edge lets go. Under 0.2 s, mono.

Usage:  python3 scripts/sfx/wax_crack.py public/assets/sfx
Writes  <out_dir>/wax-crack.wav  (48 kHz mono, -1 dBFS peak)
"""

from __future__ import annotations

import sys
import wave
from pathlib import Path

import numpy as np

SR = 48_000
PEAK = 0.89  # -1 dBFS
SEED = 20261219


def band(signal: np.ndarray, lo: float, hi: float, slope: float = 0.25) -> np.ndarray:
    """Soft band-pass via FFT with raised-cosine skirts (no scipy needed)."""
    spec = np.fft.rfft(signal)
    f = np.fft.rfftfreq(signal.size, 1 / SR)
    lo_edge, hi_edge = lo * (1 - slope), hi * (1 + slope)
    gain = np.ones_like(f)
    rising = (f >= lo_edge) & (f < lo)
    falling = (f > hi) & (f <= hi_edge)
    gain[f < lo_edge] = 0
    gain[f > hi_edge] = 0
    gain[rising] = 0.5 - 0.5 * np.cos(np.pi * (f[rising] - lo_edge) / (lo - lo_edge))
    gain[falling] = 0.5 + 0.5 * np.cos(np.pi * (f[falling] - hi) / (hi_edge - hi))
    return np.fft.irfft(spec * gain, signal.size)


def smooth(env: np.ndarray, ms: float) -> np.ndarray:
    k = max(1, int(SR * ms / 1000))
    return np.convolve(env, np.ones(k) / k, mode="same")


def snap(rng: np.random.Generator, n: int) -> np.ndarray:
    """The instant of the break: a hard, bright noise burst with no lead-in."""
    t = np.arange(n) / SR
    # Attack under a millisecond, gone in ~14 ms: brittle, not a paper thud.
    env = np.minimum(1.0, t / 0.0004) * np.exp(-t / 0.0048)
    burst = rng.standard_normal(n)
    bright = band(burst, 2200, 9000)
    edge = band(burst, 700, 4200)
    return (0.85 * bright / (np.abs(bright).max() + 1e-9) + 0.55 * edge / (np.abs(edge).max() + 1e-9)) * env


def body(n: int) -> np.ndarray:
    """Thickness of the wax under the stamp: three damped resonances, slightly detuned."""
    t = np.arange(n) / SR
    out = np.zeros(n)
    for hz, tau, amp in ((430.0, 0.017, 0.55), (805.0, 0.011, 0.42), (1480.0, 0.0065, 0.33), (2360.0, 0.0038, 0.22)):
        out += amp * np.sin(2 * np.pi * hz * t) * np.exp(-t / tau)
    return out * np.minimum(1.0, t / 0.0006)


def crumble(rng: np.random.Generator, n: int, start: float = 0.007, span: float = 0.085) -> np.ndarray:
    """Tiny grains after the snap: the wax edge breaking up, thinning out."""
    out = np.zeros(n)
    when = start
    while when < start + span:
        when += rng.exponential(0.011)  # gaps widen as the crack settles
        i = int(when * SR)
        if i >= n - 200:
            break
        age = (when - start) / span
        grain = rng.standard_normal(int(SR * 0.006)) * np.exp(-np.arange(int(SR * 0.006)) / (SR * 0.0007))
        grain = band(grain, 1800 + 1200 * age, 7500)
        out[i : i + grain.size] += grain * rng.uniform(0.25, 0.75) * (1 - 0.65 * age)
    return out


def rub(rng: np.random.Generator, n: int) -> np.ndarray:
    """A breath of dry wax/paper dust letting go (never louder than the crack)."""
    t = np.arange(n) / SR
    env = np.minimum(1.0, t / 0.003) * np.exp(-t / 0.024)
    return band(rng.standard_normal(n), 350, 2100) * env


def room(x: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """A short desk tail so the crack has air around it."""
    ir_t = np.arange(int(SR * 0.06)) / SR
    ir = band(rng.standard_normal(ir_t.size), 400, 7000) * np.exp(-ir_t / 0.014)
    ir[0] = 0
    wet = np.convolve(x, ir)[: x.size]
    return x + 0.07 * wet / (np.abs(wet).max() + 1e-9) * np.abs(x).max()


def fade_out(x: np.ndarray, ms: float = 20) -> np.ndarray:
    k = int(SR * ms / 1000)
    y = x.copy()
    y[-k:] *= np.linspace(1, 0, k)
    return y


def render() -> np.ndarray:
    rng = np.random.default_rng(SEED)
    n = int(SR * 0.22)
    sig = (
        1.0 * snap(rng, n)
        + 0.55 * body(n)
        + 0.38 * crumble(rng, n)
        + 0.16 * rub(rng, n)
    )
    sig = room(sig, rng)
    sig = fade_out(sig)
    return PEAK * sig / (np.abs(sig).max() + 1e-9)


def write_wav(path: Path, x: np.ndarray) -> None:
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 1
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    x = render()
    write_wav(out / "wax-crack.wav", x)
    # Rough loudness report: peak and short-time RMS over the first 120 ms.
    t = np.arange(x.size) / SR
    head = x[t < 0.12]
    print(f"wax-crack.wav  {x.size / SR:.2f}s  peak {np.abs(x).max():.2f}  rms(0-120ms) {np.sqrt(np.mean(head**2)):.3f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
