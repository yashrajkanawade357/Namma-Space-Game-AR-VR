# What a painted wall or ceiling has that a flat tone has not, for the pictures on the rebuilt surfaces (make-wall.py,
# make-soffit.py, make-door.py). A wall drawn in one even tone reads as freshly rendered, not as a wall: a real one is plaster
# under roller-applied paint, a little uneven at every scale, and it is lit from a few points, not evenly.
import numpy as np
from scipy import ndimage as ndi

def _noise(shape, sigma, rng):
    """Smooth random field with unit spread that repeats at the picture's edges (so the picture tiles)."""
    f = ndi.gaussian_filter(rng.normal(0, 1, shape).astype(np.float32), sigma, mode="wrap")
    return f / (f.std() + 1e-6)

def surface(h, w, px_per_m, seed, strength=1.0, roller=True, patches=1.0):
    """Brightness of a painted plaster surface around 1.0: patches where the plaster or the paint is uneven (0.4 m), smaller
    ones (8 cm), faint upright roller marks (walls only: roller=False for a ceiling), the orange-peel of roller paint, grain.
    `patches` scales the unevenness alone: under 1 for a wall that is smooth but still has its paint's fine roughness."""
    rng = np.random.default_rng(seed); m = px_per_m
    f = patches * (0.020 * _noise((h, w), 0.40 * m, rng) + 0.011 * _noise((h, w), 0.08 * m, rng))
    if roller: f += patches * 0.004 * _noise((h, w), (0.05 * m, 0.012 * m), rng)      # roller marks: longer up and down than across, barely there
    f += 0.016 * _noise((h, w), 1.3, rng) + 0.008 * rng.normal(0, 1, (h, w)).astype(np.float32)
    return 1.0 + strength * f

def warmth(h, w, px_per_m, seed):
    """A slow drift between slightly warm and slightly cool, per colour channel (lamp light against daylight and shade)."""
    n = _noise((h, w), 0.6 * px_per_m, np.random.default_rng(seed))
    return np.stack([1 + 0.004 * n, np.ones_like(n), 1 - 0.006 * n], axis=2)

def scuffs(h, w, px_per_m, seed, y_m, top=1.1):
    """Faint marks where people and trolleys brush a wall: only below `top` metres, densest near the skirting."""
    rng = np.random.default_rng(seed); m = px_per_m
    n = _noise((h, w), (0.025 * m, 0.09 * m), rng)                          # smudges longer across than up
    marks = np.clip((n - 1.5) / 1.5, 0, 1)
    return 1.0 - 0.07 * marks * np.clip((top - y_m) / top, 0, 1)

def downlights(x_m, y_m, height, spacing, offset=0.6, beam=4.0):
    """Light on a wall from a row of ceiling downlights `offset` metres in front of it, one every `spacing` metres: 0 to 1.
    Each throws an arch of light that starts a little under the ceiling and fades down the wall."""
    total = np.zeros(np.broadcast(x_m, y_m).shape, dtype=np.float32)
    for k in range(-2, 4):
        dx, dy = x_m - (k + 0.5) * spacing, np.maximum(height - y_m, 1e-3)
        r = np.sqrt(dx * dx + dy * dy + offset * offset)
        total += (dy / r) ** beam * (offset / r) / (r * r)                  # the lamp's beam, the slant of the wall to it, distance
    return total / total.max()
