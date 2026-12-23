//! Four `f32` lanes: WebAssembly SIMD in the browser, plain arrays in native tests.
//! Inputs are never NaN, so minimum and maximum may use the pseudo-minimum instructions.

pub const LANES: usize = 4;
/// Restores the exponent bias after dividing the bits of a float by three.
const CBRT_BIAS: i32 = 709_921_077;

#[cfg(target_arch = "wasm32")]
mod lanes {
    use core::arch::wasm32::*;

    #[derive(Clone, Copy)]
    pub struct F32x4(v128);

    impl F32x4 {
        #[inline(always)]
        pub fn new([a, b, c, d]: [f32; 4]) -> Self {
            Self(f32x4(a, b, c, d))
        }
        #[inline(always)]
        pub fn splat(value: f32) -> Self {
            Self(f32x4_splat(value))
        }
        #[inline(always)]
        pub fn to_array(self) -> [f32; 4] {
            [
                f32x4_extract_lane::<0>(self.0),
                f32x4_extract_lane::<1>(self.0),
                f32x4_extract_lane::<2>(self.0),
                f32x4_extract_lane::<3>(self.0),
            ]
        }
        #[inline(always)]
        pub fn add(self, other: Self) -> Self {
            Self(f32x4_add(self.0, other.0))
        }
        #[inline(always)]
        pub fn sub(self, other: Self) -> Self {
            Self(f32x4_sub(self.0, other.0))
        }
        #[inline(always)]
        pub fn mul(self, other: Self) -> Self {
            Self(f32x4_mul(self.0, other.0))
        }
        #[inline(always)]
        pub fn div(self, other: Self) -> Self {
            Self(f32x4_div(self.0, other.0))
        }
        /// A cube root estimate within a few percent for positive normal numbers.
        #[inline(always)]
        pub fn cbrt_estimate(self) -> Self {
            let third = f32x4_mul(f32x4_convert_i32x4(self.0), f32x4_splat(1.0 / 3.0));
            Self(i32x4_add(
                i32x4_trunc_sat_f32x4(third),
                i32x4_splat(super::CBRT_BIAS),
            ))
        }
        #[inline(always)]
        pub fn min(self, other: Self) -> Self {
            Self(f32x4_pmin(self.0, other.0))
        }
        #[inline(always)]
        pub fn max(self, other: Self) -> Self {
            Self(f32x4_pmax(self.0, other.0))
        }
        /// Lanes of `yes` where `self < other`, lanes of `no` elsewhere.
        #[inline(always)]
        pub fn select_less(self, other: Self, yes: Self, no: Self) -> Self {
            Self(v128_bitselect(yes.0, no.0, f32x4_lt(self.0, other.0)))
        }
    }
}

#[cfg(not(target_arch = "wasm32"))]
mod lanes {
    use std::array::from_fn;

    #[derive(Clone, Copy)]
    pub struct F32x4([f32; 4]);

    impl F32x4 {
        pub fn new(values: [f32; 4]) -> Self {
            Self(values)
        }
        pub fn splat(value: f32) -> Self {
            Self([value; 4])
        }
        pub fn to_array(self) -> [f32; 4] {
            self.0
        }
        pub fn add(self, other: Self) -> Self {
            Self(from_fn(|lane| self.0[lane] + other.0[lane]))
        }
        pub fn sub(self, other: Self) -> Self {
            Self(from_fn(|lane| self.0[lane] - other.0[lane]))
        }
        pub fn mul(self, other: Self) -> Self {
            Self(from_fn(|lane| self.0[lane] * other.0[lane]))
        }
        pub fn div(self, other: Self) -> Self {
            Self(from_fn(|lane| self.0[lane] / other.0[lane]))
        }
        pub fn cbrt_estimate(self) -> Self {
            Self(self.0.map(|value| {
                let third = value.to_bits() as i32 as f32 * (1.0 / 3.0);
                f32::from_bits((third as i32 + super::CBRT_BIAS) as u32)
            }))
        }
        pub fn min(self, other: Self) -> Self {
            Self(from_fn(|lane| self.0[lane].min(other.0[lane])))
        }
        pub fn max(self, other: Self) -> Self {
            Self(from_fn(|lane| self.0[lane].max(other.0[lane])))
        }
        pub fn select_less(self, other: Self, yes: Self, no: Self) -> Self {
            Self(from_fn(|lane| {
                if self.0[lane] < other.0[lane] {
                    yes.0[lane]
                } else {
                    no.0[lane]
                }
            }))
        }
    }
}

/// The smallest and largest nonzero red value of `depth` among pixels that are not transparent
/// in either RGBA image, or (255, 0) if there are none. Both slices have the same length.
#[cfg(target_arch = "wasm32")]
pub fn depth_extremes(rgb: &[u8], depth: &[u8]) -> (u8, u8) {
    use core::arch::wasm32::*;

    let ones = u8x16_splat(1);
    // The minimum is tracked one lower, so that 0 wraps to 255 and never wins.
    let (mut lowest, mut highest) = (u8x16_splat(255), u8x16_splat(0));
    let blocks = rgb.chunks_exact(16).zip(depth.chunks_exact(16));
    for (rgb, depth) in blocks {
        // SAFETY: both chunks are 16 bytes long and v128_load accepts any alignment.
        let (rgb, depth) = unsafe {
            (
                v128_load(rgb.as_ptr().cast()),
                v128_load(depth.as_ptr().cast()),
            )
        };
        let opaque = u32x4_ne(u32x4_shr(u8x16_min(rgb, depth), 24), u32x4_splat(0));
        let value = v128_and(v128_and(depth, u32x4_splat(255)), opaque);
        lowest = u8x16_min(lowest, u8x16_sub(value, ones));
        highest = u8x16_max(highest, value);
    }
    let rest = rgb.len() - rgb.len() % 16;
    let (mut min, mut max) = depth_extremes_scalar(&rgb[rest..], &depth[rest..]);
    let (mut low, mut high) = ([0u8; 16], [0u8; 16]);
    // SAFETY: both arrays are 16 bytes long and v128_store accepts any alignment.
    unsafe {
        v128_store(low.as_mut_ptr().cast(), lowest);
        v128_store(high.as_mut_ptr().cast(), highest);
    }
    for lane in 0..16 {
        min = min.min(low[lane].saturating_add(1));
        max = max.max(high[lane]);
    }
    (min, max)
}

#[cfg(not(target_arch = "wasm32"))]
pub fn depth_extremes(rgb: &[u8], depth: &[u8]) -> (u8, u8) {
    depth_extremes_scalar(rgb, depth)
}

fn depth_extremes_scalar(rgb: &[u8], depth: &[u8]) -> (u8, u8) {
    let pixels = rgb.chunks_exact(4).zip(depth.chunks_exact(4));
    pixels
        .filter(|(rgb, depth)| depth[0] > 0 && depth[3] > 0 && rgb[3] > 0)
        .fold((255, 0), |(min, max), (_, depth)| {
            (min.min(depth[0]), max.max(depth[0]))
        })
}

pub use lanes::F32x4;
