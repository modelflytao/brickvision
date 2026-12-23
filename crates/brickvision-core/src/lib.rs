//! Pure BrickVision algorithms. This crate knows nothing about the browser.

mod color;
mod error;
mod progress;

pub use color::{match_pixels, Palette};
pub use error::KernelError;
pub use progress::Progress;
