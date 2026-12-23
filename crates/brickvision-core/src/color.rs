//! Nearest palette color in CIE LAB, identical to `src/lib/image-processing/match-core.ts`.

use crate::{KernelError, Progress};
use std::sync::OnceLock;

/// Upper bound for the difference between two approximate distances and their exact
/// counterparts: component errors up to 0.01 give at most 0.035, plus rounding headroom.
const AMBIGUITY: f32 = 0.05;
const LANES: usize = 4;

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

/// Cube root of a positive number: bit estimate plus two Halley steps.
fn fast_cbrt(value: f32) -> f32 {
    let mut root = f32::from_bits(value.to_bits() / 3 + 709_921_077);
    for _ in 0..2 {
        let cube = root * root * root;
        root *= (cube + 2.0 * value) / (2.0 * cube + value);
    }
    root
}

fn fast_lab(r: u8, g: u8, b: u8) -> [f32; 3] {
    let table = &linear().fast;
    let (r, g, b) = (table[r as usize], table[g as usize], table[b as usize]);
    let curve = |value: f32| {
        if value > 0.008856 {
            fast_cbrt(value)
        } else {
            7.787 * value + 16.0 / 116.0
        }
    };
    let fx = curve((r * 0.4124 + g * 0.3576 + b * 0.1805) / 95.047);
    let fy = curve((r * 0.2126 + g * 0.7152 + b * 0.0722) / 100.0);
    let fz = curve((r * 0.0193 + g * 0.1192 + b * 0.9505) / 108.883);
    [116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz)]
}

pub struct Palette {
    ids: Vec<i32>,
    exact: Vec<[f64; 3]>,
    /// One `[l; 4], [a; 4], [b; 4]` block per four colors, padded with unreachable values.
    fast: Vec<[[f32; LANES]; 3]>,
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
            .chunks(LANES)
            .map(|block| {
                std::array::from_fn(|axis| {
                    std::array::from_fn(|lane| {
                        block.get(lane).map_or(1.0e9, |color| color[axis] as f32)
                    })
                })
            })
            .collect();
        Ok(Self {
            ids: ids.to_vec(),
            exact,
            fast,
        })
    }

    /// The closest color by exact LAB distance. Approximate distances rule out all but
    /// the near-equidistant candidates, which are then compared exactly.
    pub fn nearest(&self, r: u8, g: u8, b: u8) -> i32 {
        let lab = fast_lab(r, g, b);
        let mut lowest = [f32::INFINITY; LANES];
        for block in &self.fast {
            let distances = block_distances(block, lab);
            for lane in 0..LANES {
                lowest[lane] = if distances[lane] < lowest[lane] {
                    distances[lane]
                } else {
                    lowest[lane]
                };
            }
        }
        let minimum = lowest.into_iter().fold(f32::INFINITY, f32::min);
        let limit = (minimum.sqrt() + AMBIGUITY).powi(2);

        let (mut candidate, mut count) = (0, 0);
        let mut best = (f64::INFINITY, 0);
        let mut target = None;
        for (index, block) in self.fast.iter().enumerate() {
            let distances = block_distances(block, lab);
            let mut close = 0u32;
            for (lane, distance) in distances.iter().enumerate() {
                close |= u32::from(*distance <= limit) << lane;
            }
            while close != 0 {
                let entry = index * LANES + close.trailing_zeros() as usize;
                close &= close - 1;
                if count > 0 {
                    let exact = *target.get_or_insert_with(|| exact_lab(r, g, b));
                    if count == 1 {
                        best = (self.exact_distance(candidate, exact), candidate);
                    }
                    let distance = self.exact_distance(entry, exact);
                    if distance < best.0 {
                        best = (distance, entry);
                    }
                }
                candidate = entry;
                count += 1;
            }
        }
        self.ids[if count > 1 { best.1 } else { candidate }]
    }

    fn exact_distance(&self, entry: usize, lab: [f64; 3]) -> f64 {
        let color = self.exact[entry];
        let (l, a, b) = (lab[0] - color[0], lab[1] - color[1], lab[2] - color[2]);
        l * l + a * a + b * b
    }
}

#[inline(always)]
fn block_distances(block: &[[f32; LANES]; 3], lab: [f32; 3]) -> [f32; LANES] {
    std::array::from_fn(|lane| {
        let l = block[0][lane] - lab[0];
        let a = block[1][lane] - lab[1];
        let b = block[2][lane] - lab[2];
        l * l + a * a + b * b
    })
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
    let mut previous = None;
    for (row, line) in rgba.chunks_exact(width * 4).enumerate() {
        for pixel in line.chunks_exact(4) {
            let color = if pixel[3] == 255 {
                [pixel[0], pixel[1], pixel[2]]
            } else {
                let alpha = f64::from(pixel[3]) / 255.0;
                [0, 1, 2].map(|channel| over_white(pixel[channel], alpha))
            };
            let id = match previous {
                Some((last, id)) if last == color => id,
                _ => palette.nearest(color[0], color[1], color[2]),
            };
            previous = Some((color, id));
            cells.push(id);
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
        for (index, [r, g, b]) in RGB.into_iter().enumerate() {
            assert_eq!(palette().nearest(r, g, b), 10 + index as i32);
        }
    }

    #[test]
    fn ties_choose_the_first_palette_entry() {
        let tied = Palette::new(&[7, 3], &[9, 9, 9, 9, 9, 9]).unwrap();
        assert_eq!(tied.nearest(200, 10, 90), 7);
    }

    #[test]
    fn transparent_pixels_use_white_backing() {
        assert_eq!(matched(&[0, 0, 0, 0], 1, 1), Ok(vec![11]));
        assert_eq!(matched(&[0, 0, 0, 255], 1, 1), Ok(vec![10]));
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
        for value in 0..1u32 << 24 {
            let [_, r, g, b] = value.to_be_bytes();
            let (exact, fast) = (exact_lab(r, g, b), fast_lab(r, g, b));
            for axis in 0..3 {
                worst = worst.max((exact[axis] - f64::from(fast[axis])).abs());
            }
        }
        assert!(worst <= 0.01, "worst component error {worst}");
    }
}
