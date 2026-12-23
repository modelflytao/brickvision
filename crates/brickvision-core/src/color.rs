//! Nearest palette color in CIE LAB, identical to `src/lib/image-processing/match-core.ts`.

use crate::simd::{F32x4, LANES};
use crate::{KernelError, Progress};
use std::sync::OnceLock;

/// Upper bound for the difference between two approximate distances and their exact
/// counterparts: component errors up to 0.01 give at most 0.035, plus rounding headroom.
const AMBIGUITY: f32 = 0.05;

/// sRGB channel values converted to linear light, scaled to 0..=100.
struct Linear {
    exact: [f64; 256],
    fast: [f32; 256],
}

fn linear() -> &'static Linear {
    static TABLE: OnceLock<Linear> = OnceLock::new();
    TABLE.get_or_init(|| {
        let exact: [f64; 256] = std::array::from_fn(|value| {
            let channel = value as f64 / 255.0;
            let light = if channel > 0.04045 {
                ((channel + 0.055) / 1.055).powf(2.4)
            } else {
                channel / 12.92
            };
            light * 100.0
        });
        Linear {
            exact,
            fast: exact.map(|value| value as f32),
        }
    })
}

/// Same formula, constants and evaluation order as `rgbToLab` in colors.ts.
fn exact_lab(r: u8, g: u8, b: u8) -> [f64; 3] {
    let table = &linear().exact;
    let (r, g, b) = (table[r as usize], table[g as usize], table[b as usize]);
    let x = r * 0.4124 + g * 0.3576 + b * 0.1805;
    let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
    let z = r * 0.0193 + g * 0.1192 + b * 0.9505;
    let curve = |value: f64, white: f64| {
        if value / white > 0.008856 {
            (value / white).powf(1.0 / 3.0)
        } else {
            7.787 * value / white + 16.0 / 116.0
        }
    };
    let (fx, fy, fz) = (curve(x, 95.047), curve(y, 100.0), curve(z, 108.883));
    [116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz)]
}

/// Cube root of positive numbers: bit estimate plus two Halley steps.
#[inline(always)]
fn fast_cbrt(value: F32x4) -> F32x4 {
    let doubled = value.add(value);
    let mut root = value.cbrt_estimate();
    for _ in 0..2 {
        let cube = root.mul(root).mul(root);
        root = root.mul(cube.add(doubled).div(cube.add(cube).add(value)));
    }
    root
}

/// Approximate L, a and b of four colors; each component is within 0.01 of `exact_lab`.
#[inline(always)]
fn fast_lab(colors: &[[u8; 3]; LANES]) -> [F32x4; 3] {
    let table = &linear().fast;
    let channel = |index: usize| F32x4::new(colors.map(|color| table[color[index] as usize]));
    let (r, g, b) = (channel(0), channel(1), channel(2));
    // Matrix rows divided by the white point.
    let curve = |x: f32, y: f32, z: f32, white: f32| {
        let weighted = |channel: F32x4, weight: f32| channel.mul(F32x4::splat(weight / white));
        let value = weighted(r, x).add(weighted(g, y)).add(weighted(b, z));
        let line = value
            .mul(F32x4::splat(7.787))
            .add(F32x4::splat(16.0 / 116.0));
        value.select_less(F32x4::splat(0.008856), line, fast_cbrt(value))
    };
    let fx = curve(0.4124, 0.3576, 0.1805, 95.047);
    let fy = curve(0.2126, 0.7152, 0.0722, 100.0);
    let fz = curve(0.0193, 0.1192, 0.9505, 108.883);
    [
        fy.mul(F32x4::splat(116.0)).sub(F32x4::splat(16.0)),
        fx.sub(fy).mul(F32x4::splat(500.0)),
        fy.sub(fz).mul(F32x4::splat(200.0)),
    ]
}

/// Pixels matched together: two vectors share every load of a palette color.
const BATCH: usize = 2 * LANES;

pub struct Palette {
    ids: Vec<i32>,
    exact: Vec<[f64; 3]>,
    /// L, a, b and the palette position, repeated in every lane.
    fast: Vec<[F32x4; 4]>,
}

/// The two smallest approximate distances of four pixels, and the position of the smallest.
#[derive(Clone, Copy)]
struct Nearest {
    lab: [F32x4; 3],
    best: F32x4,
    second: F32x4,
    position: F32x4,
}

impl Nearest {
    #[inline(always)]
    fn new(pixels: &[[u8; 3]]) -> Self {
        let far = F32x4::splat(f32::INFINITY);
        Self {
            lab: fast_lab(&[pixels[0], pixels[1], pixels[2], pixels[3]]),
            best: far,
            second: far,
            position: F32x4::splat(0.0),
        }
    }

    #[inline(always)]
    fn visit(&mut self, color: &[F32x4; 4]) {
        let l = self.lab[0].sub(color[0]);
        let a = self.lab[1].sub(color[1]);
        let b = self.lab[2].sub(color[2]);
        let distance = l.mul(l).add(a.mul(a)).add(b.mul(b));
        self.position = distance.select_less(self.best, color[3], self.position);
        self.second = self.second.min(self.best.max(distance));
        self.best = self.best.min(distance);
    }
}

impl Palette {
    /// `rgb` holds three bytes per id. Earlier entries win ties.
    pub fn new(ids: &[i32], rgb: &[u8]) -> Result<Self, KernelError> {
        if ids.is_empty() {
            return Err(KernelError::EmptyPalette);
        }
        if rgb.len() != ids.len() * 3 {
            return Err(KernelError::PixelBufferSize);
        }
        let exact: Vec<[f64; 3]> = rgb
            .chunks_exact(3)
            .map(|color| exact_lab(color[0], color[1], color[2]))
            .collect();
        let fast = exact
            .iter()
            .enumerate()
            .map(|(position, &[l, a, b])| {
                // Positions are small integers, which f32 represents exactly.
                [l as f32, a as f32, b as f32, position as f32].map(F32x4::splat)
            })
            .collect();
        Ok(Self {
            ids: ids.to_vec(),
            exact,
            fast,
        })
    }

    /// The closest colors by exact LAB distance. Approximate distances settle every pixel whose
    /// runner-up is clearly farther away; near-equidistant pixels are compared exactly.
    ///
    /// Kept out of line: browsers optimize a function while it is being called repeatedly, but
    /// cannot replace one long-running call.
    #[inline(never)]
    fn nearest(&self, pixels: &[[u8; 3]; BATCH], cells: &mut Vec<i32>, count: usize) {
        let mut low = Nearest::new(&pixels[..LANES]);
        let mut high = Nearest::new(&pixels[LANES..]);
        for color in &self.fast {
            low.visit(color);
            high.visit(color);
        }
        for (pixels, nearest) in pixels[..count].chunks(LANES).zip([low, high]) {
            let best = nearest.best.to_array();
            let second = nearest.second.to_array();
            let position = nearest.position.to_array();
            for (lane, &pixel) in pixels.iter().enumerate() {
                let limit = best[lane].sqrt() + AMBIGUITY;
                let entry = if second[lane] <= limit * limit {
                    self.exact_nearest(pixel)
                } else {
                    position[lane] as usize
                };
                cells.push(self.ids[entry]);
            }
        }
    }

    /// The closest palette id of every color.
    pub fn closest(&self, colors: &[[u8; 3]]) -> Vec<i32> {
        let mut ids = Vec::with_capacity(colors.len());
        let mut batch = [[0; 3]; BATCH];
        for chunk in colors.chunks(BATCH) {
            batch[..chunk.len()].copy_from_slice(chunk);
            self.nearest(&batch, &mut ids, chunk.len());
        }
        ids
    }

    fn exact_nearest(&self, [r, g, b]: [u8; 3]) -> usize {
        let lab = exact_lab(r, g, b);
        let mut best = (f64::INFINITY, 0);
        for (entry, color) in self.exact.iter().enumerate() {
            let (l, a, b) = (lab[0] - color[0], lab[1] - color[1], lab[2] - color[2]);
            let distance = l * l + a * a + b * b;
            if distance < best.0 {
                best = (distance, entry);
            }
        }
        best.1
    }
}

/// Composite a channel over white, rounding halves up as `Math.round` does.
fn over_white(value: u8, alpha: f64) -> u8 {
    (f64::from(value) * alpha + 255.0 * (1.0 - alpha) + 0.5).floor() as u8
}

/// Match RGBA pixels to palette ids in row order.
pub fn match_pixels(
    rgba: &[u8],
    width: usize,
    height: usize,
    palette: &Palette,
    progress: &mut dyn FnMut(u32),
) -> Result<Vec<i32>, KernelError> {
    if width == 0 || height == 0 || rgba.len() != width * height * 4 {
        return Err(KernelError::PixelBufferSize);
    }
    let mut progress = Progress::new(progress);
    let mut cells = Vec::with_capacity(width * height);
    let mut batch = [[0; 3]; BATCH];
    for (row, line) in rgba.chunks_exact(width * 4).enumerate() {
        for pixels in line.chunks(BATCH * 4) {
            for (color, pixel) in batch.iter_mut().zip(pixels.chunks_exact(4)) {
                *color = if pixel[3] == 255 {
                    [pixel[0], pixel[1], pixel[2]]
                } else {
                    let alpha = f64::from(pixel[3]) / 255.0;
                    [0, 1, 2].map(|channel| over_white(pixel[channel], alpha))
                };
            }
            palette.nearest(&batch, &mut cells, pixels.len() / 4);
        }
        progress.advance(0, row + 1, height);
    }
    Ok(cells)
}

#[cfg(test)]
mod tests {
    use super::*;

    const RGB: [[u8; 3]; 5] = [
        [0, 0, 0],
        [255, 255, 255],
        [180, 0, 0],
        [30, 90, 168],
        [250, 200, 10],
    ];

    fn palette() -> Palette {
        Palette::new(&[10, 11, 12, 13, 14], &RGB.concat()).unwrap()
    }

    fn matched(rgba: &[u8], width: usize, height: usize) -> Result<Vec<i32>, KernelError> {
        match_pixels(rgba, width, height, &palette(), &mut |_| {})
    }

    #[test]
    fn exact_palette_colors_map_to_themselves() {
        let rgba: Vec<u8> = RGB.iter().flat_map(|&[r, g, b]| [r, g, b, 255]).collect();
        assert_eq!(matched(&rgba, 5, 1), Ok(vec![10, 11, 12, 13, 14]));
    }

    #[test]
    fn ties_choose_the_first_palette_entry() {
        let tied = Palette::new(&[7, 3], &[9, 9, 9, 9, 9, 9]).unwrap();
        assert_eq!(
            match_pixels(&[200, 10, 90, 255], 1, 1, &tied, &mut |_| {}),
            Ok(vec![7])
        );
    }

    #[test]
    fn transparent_pixels_use_white_backing() {
        assert_eq!(matched(&[0, 0, 0, 0], 1, 1), Ok(vec![11]));
        assert_eq!(matched(&[0, 0, 0, 255], 1, 1), Ok(vec![10]));
    }

    #[test]
    fn batches_agree_with_the_exact_search_at_every_row_length() {
        let palette = palette();
        for width in [1, 15, 16, 17, 40] {
            let rgba: Vec<u8> = (0..width as u32 * 3)
                .flat_map(|index| {
                    let [_, r, g, b] = index.wrapping_mul(2_654_435_761).to_be_bytes();
                    [r, g, b, 255]
                })
                .collect();
            let expected: Vec<i32> = rgba
                .chunks_exact(4)
                .map(|pixel| palette.ids[palette.exact_nearest([pixel[0], pixel[1], pixel[2]])])
                .collect();
            assert_eq!(matched(&rgba, width, 3), Ok(expected));
        }
    }

    #[test]
    fn rejects_wrong_buffer_length_and_empty_palette() {
        assert_eq!(matched(&[0; 4], 2, 1), Err(KernelError::PixelBufferSize));
        assert_eq!(matched(&[], 0, 1), Err(KernelError::PixelBufferSize));
        assert_eq!(
            Palette::new(&[], &[]).err(),
            Some(KernelError::EmptyPalette)
        );
        assert_eq!(
            Palette::new(&[1, 2], &[0; 3]).err(),
            Some(KernelError::PixelBufferSize)
        );
    }

    #[test]
    fn progress_ends_at_one_hundred() {
        let mut seen = Vec::new();
        match_pixels(&[255; 4 * 300], 1, 300, &palette(), &mut |value| {
            seen.push(value)
        })
        .unwrap();
        assert_eq!(seen.last(), Some(&100));
        assert!(seen.len() <= 101);
    }

    #[test]
    #[ignore = "visits all 2^24 colors; run with --release -- --ignored"]
    fn fast_lab_error_is_within_bound() {
        let mut worst = 0.0f64;
        for first in (0..1u32 << 24).step_by(LANES) {
            let colors: [[u8; 3]; LANES] = std::array::from_fn(|lane| {
                let [_, r, g, b] = (first + lane as u32).to_be_bytes();
                [r, g, b]
            });
            let fast = fast_lab(&colors).map(F32x4::to_array);
            for (lane, [r, g, b]) in colors.into_iter().enumerate() {
                let exact = exact_lab(r, g, b);
                for axis in 0..3 {
                    worst = worst.max((exact[axis] - f64::from(fast[axis][lane])).abs());
                }
            }
        }
        assert!(worst <= 0.01, "worst component error {worst}");
    }
}
