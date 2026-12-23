//! Browser bindings: argument and error conversion only.
//! Failures are thrown as the numeric codes of `KernelError`.

use brickvision_core::{KernelError, Palette};
use js_sys::Function;
use wasm_bindgen::prelude::*;

fn code(error: KernelError) -> JsValue {
    JsValue::from(error as u32)
}

fn reporter(callback: &Function) -> impl FnMut(u32) + '_ {
    move |percent| {
        // A failing listener must not abort the computation.
        let _ = callback.call1(&JsValue::NULL, &JsValue::from(percent));
    }
}

#[wasm_bindgen]
pub fn match_pixels(
    rgba: &[u8],
    width: usize,
    height: usize,
    ids: &[i32],
    rgb: &[u8],
    progress: &Function,
) -> Result<Vec<i32>, JsValue> {
    let palette = Palette::new(ids, rgb).map_err(code)?;
    brickvision_core::match_pixels(rgba, width, height, &palette, &mut reporter(progress))
        .map_err(code)
}
