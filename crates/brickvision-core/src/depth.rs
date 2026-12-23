//! Columns of bricks from a color image and a depth map, identical to `depthToLayers` in the
//! original voxelizer.ts. Callers scan the full images first and then pass the sampled pixels.

use crate::simd::depth_extremes;
use crate::{Grid, KernelError, Palette, Progress};

/// The smallest and largest valid depth. Zero and transparent pixels are not valid.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct DepthRange {
    min: u8,
    max: u8,
}

impl Default for DepthRange {
    fn default() -> Self {
        Self { min: 255, max: 0 }
    }
}

impl DepthRange {
    /// Include more RGBA pixels. Returns whether the range already spans every valid depth,
    /// in which case the remaining pixels cannot change it.
    pub fn scan(&mut self, rgb: &[u8], depth: &[u8]) -> Result<bool, KernelError> {
        if rgb.len() != depth.len() || !rgb.len().is_multiple_of(4) {
            return Err(KernelError::ImagePairMismatch);
        }
        let (min, max) = depth_extremes(rgb, depth);
        self.min = self.min.min(min);
        self.max = self.max.max(max);
        Ok(self.min == 1 && self.max == 255)
    }

    /// Layers of a valid depth. Halves round up without the error of adding 0.5 first, which
    /// turns 0.49999999999999994 into 1 and would differ from `Math.round`.
    fn height(&self, value: u8, layers: usize) -> usize {
        if self.max == self.min {
            return layers;
        }
        let share = f64::from(value - self.min) / f64::from(self.max - self.min);
        let level = share * (layers - 1) as f64;
        let below = level.floor();
        1 + below as usize + usize::from(level - below >= 0.5)
    }
}

/// Build columns from one sampled RGBA pixel per cell. `size` is width, depth and layers;
/// `range` must cover the samples.
pub fn depth_to_voxels(
    rgb: &[u8],
    depth: &[u8],
    [width, rows, layers]: [usize; 3],
    range: DepthRange,
    palette: &Palette,
    progress: &mut dyn FnMut(u32),
) -> Result<Grid, KernelError> {
    let area = width * rows;
    if area == 0 || layers == 0 || rgb.len() != area * 4 || depth.len() != area * 4 {
        return Err(KernelError::ImagePairMismatch);
    }
    if range.max == 0 {
        return Err(KernelError::NoValidDepth);
    }
    let mut progress = Progress::new(progress);
    let mut colors = Vec::with_capacity(area);
    let mut heights = vec![0i32; area];
    let pixels = rgb.chunks_exact(4).zip(depth.chunks_exact(4));
    for (height, (color, depth)) in heights.iter_mut().zip(pixels) {
        if depth[0] > 0 && depth[3] > 0 && color[3] > 0 {
            *height = range.height(depth[0], layers) as i32;
        }
        colors.push([color[0], color[1], color[2]]);
    }
    if heights.iter().all(|&height| height == 0) {
        return Err(KernelError::NoSampledDepth);
    }
    let ids = palette.closest(&colors);
    let mut cells = vec![-1; area * layers];
    for (layer, cells) in cells.chunks_exact_mut(area).enumerate() {
        for ((cell, &height), &id) in cells.iter_mut().zip(&heights).zip(&ids) {
            *cell = if (layer as i32) < height { id } else { -1 };
        }
        progress.advance(5, layer + 1, layers);
    }
    Ok(Grid {
        width,
        depth: rows,
        layers,
        cells,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const RGB: [u8; 9] = [255, 255, 255, 0, 0, 0, 180, 0, 0];

    fn gray(values: &[u8]) -> Vec<u8> {
        values.iter().flat_map(|&v| [v, v, v, 255]).collect()
    }

    fn voxels(rgb: &[u8], depth: &[u8], size: [usize; 3]) -> Result<(Grid, Vec<u32>), KernelError> {
        let palette = Palette::new(&[7, 8, 9], &RGB).unwrap();
        let mut range = DepthRange::default();
        range.scan(rgb, depth)?;
        let mut seen = Vec::new();
        depth_to_voxels(rgb, depth, size, range, &palette, &mut |value| {
            seen.push(value)
        })
        .map(|grid| (grid, seen))
    }

    fn heights(grid: &Grid) -> Vec<usize> {
        let area = grid.width * grid.depth;
        (0..area)
            .map(|column| {
                (0..grid.layers)
                    .filter(|layer| grid.cells[layer * area + column] >= 0)
                    .count()
            })
            .collect()
    }

    #[test]
    fn constant_depth_fills_the_requested_height() {
        let (grid, _) = voxels(&gray(&[255; 4]), &gray(&[128; 4]), [2, 2, 4]).unwrap();
        assert_eq!(
            grid,
            Grid {
                width: 2,
                depth: 2,
                layers: 4,
                cells: vec![7; 16]
            }
        );
    }

    #[test]
    fn minimum_depth_keeps_one_layer_and_zero_is_empty() {
        let (grid, _) = voxels(&gray(&[255; 3]), &gray(&[0, 1, 255]), [3, 1, 3]).unwrap();
        assert_eq!(grid.cells, [-1, 7, 7, -1, -1, 7, -1, -1, 7]);
    }

    #[test]
    fn depth_layers_share_one_color_per_column() {
        let rgb = gray(&[255, 0]);
        let (grid, _) = voxels(&rgb, &gray(&[1, 255]), [2, 1, 64]).unwrap();
        assert_eq!(heights(&grid), [1, 64]);
        assert_eq!(grid.cells[0], 7);
        assert!((0..64).all(|layer| grid.cells[layer * 2 + 1] == 8));
    }

    #[test]
    fn transparent_pixels_in_either_image_are_empty() {
        let (mut rgb, mut depth) = (gray(&[255; 3]), gray(&[1, 9, 200]));
        rgb[3] = 0;
        depth[11] = 0;
        let (grid, _) = voxels(&rgb, &depth, [3, 1, 2]).unwrap();
        // Transparent pixels do not stretch the depth range either.
        assert_eq!(heights(&grid), [0, 2, 0]);
    }

    #[test]
    fn heights_round_like_math_round() {
        // (2 - 1) / (99 - 1) * 49 is 0.49999999999999994, which adding 0.5 would round up.
        let (grid, _) = voxels(&gray(&[255; 3]), &gray(&[1, 2, 99]), [3, 1, 50]).unwrap();
        assert_eq!(heights(&grid), [1, 1, 50]);
        // An exact half rounds up.
        let (grid, _) = voxels(&gray(&[255; 3]), &gray(&[1, 2, 3]), [3, 1, 2]).unwrap();
        assert_eq!(heights(&grid), [1, 2, 2]);
    }

    #[test]
    fn scanning_in_pieces_finds_the_same_range_and_reports_when_it_is_full() {
        let depth = gray(&[0, 9, 40, 255, 1, 77, 3]);
        let rgb = gray(&[255; 7]);
        let mut whole = DepthRange::default();
        assert_eq!(whole.scan(&rgb, &depth), Ok(true));
        let mut pieces = DepthRange::default();
        assert_eq!(pieces.scan(&rgb[..16], &depth[..16]), Ok(false));
        assert_eq!(pieces.scan(&rgb[16..], &depth[16..]), Ok(true));
        assert_eq!(whole, pieces);
        assert_eq!(
            DepthRange::default().scan(&rgb[..12], &depth[..12]),
            Ok(false)
        );
    }

    #[test]
    fn rejects_empty_unsampled_and_mismatched_images() {
        let white = gray(&[255]);
        assert_eq!(
            voxels(&white, &gray(&[0]), [1, 1, 4]).err(),
            Some(KernelError::NoValidDepth)
        );
        assert_eq!(
            DepthRange::default().scan(&white, &[]),
            Err(KernelError::ImagePairMismatch)
        );
        assert_eq!(
            voxels(&white, &gray(&[5]), [2, 1, 4]).err(),
            Some(KernelError::ImagePairMismatch)
        );
        let palette = Palette::new(&[7], &RGB[..3]).unwrap();
        let mut range = DepthRange::default();
        range.scan(&white, &gray(&[5])).unwrap();
        let unsampled =
            depth_to_voxels(&white, &gray(&[0]), [1, 1, 4], range, &palette, &mut |_| {});
        assert_eq!(unsampled.err(), Some(KernelError::NoSampledDepth));
    }

    #[test]
    fn progress_ends_at_one_hundred() {
        let (_, seen) = voxels(&gray(&[255; 300]), &gray(&[9; 300]), [2, 150, 3]).unwrap();
        assert_eq!(seen.last(), Some(&100));
        assert!(seen.len() <= 101);
    }
}
