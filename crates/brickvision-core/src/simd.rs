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

pub use lanes::F32x4;
