//! Browser bindings: argument and error conversion only.
//! Failures are thrown as the numeric codes of `KernelError`.

use brickvision_core::{Grid, KernelError, Palette};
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

/// A voxel grid handed to JavaScript. `take_cells` moves the cells out, so call it once.
#[wasm_bindgen]
pub struct KernelGrid {
    #[wasm_bindgen(readonly)]
    pub width: usize,
    #[wasm_bindgen(readonly)]
    pub depth: usize,
    #[wasm_bindgen(readonly)]
    pub layers: usize,
    cells: Vec<i32>,
}

#[wasm_bindgen]
impl KernelGrid {
    pub fn take_cells(&mut self) -> Vec<i32> {
        std::mem::take(&mut self.cells)
    }
}

impl From<Grid> for KernelGrid {
    fn from(grid: Grid) -> Self {
        Self {
            width: grid.width,
            depth: grid.depth,
            layers: grid.layers,
            cells: grid.cells,
        }
    }
}

#[wasm_bindgen]
pub fn obj_to_voxels(
    text: &str,
    max_width: usize,
    max_depth: usize,
    max_layers: usize,
    color_id: i32,
    progress: &Function,
) -> Result<KernelGrid, JsValue> {
    brickvision_core::voxelize_obj(
        text,
        max_width,
        max_depth,
        max_layers,
        color_id,
        &mut reporter(progress),
    )
    .map(KernelGrid::from)
    .map_err(code)
}
