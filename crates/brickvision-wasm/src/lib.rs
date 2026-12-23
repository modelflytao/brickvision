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

/// The depth range of an image pair, collected piece by piece so that large images never have
/// to fit into kernel memory.
#[wasm_bindgen]
#[derive(Default)]
pub struct DepthRange(brickvision_core::DepthRange);

#[wasm_bindgen]
impl DepthRange {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    /// Returns true once further pixels cannot change the range.
    pub fn scan(&mut self, rgb: &[u8], depth: &[u8]) -> Result<bool, JsValue> {
        self.0.scan(rgb, depth).map_err(code)
    }
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn depth_to_voxels(
    rgb: &[u8],
    depth: &[u8],
    width: usize,
    rows: usize,
    layers: usize,
    range: &DepthRange,
    ids: &[i32],
    palette_rgb: &[u8],
    progress: &Function,
) -> Result<KernelGrid, JsValue> {
    let palette = Palette::new(ids, palette_rgb).map_err(code)?;
    brickvision_core::depth_to_voxels(
        rgb,
        depth,
        [width, rows, layers],
        range.0,
        &palette,
        &mut reporter(progress),
    )
    .map(KernelGrid::from)
    .map_err(code)
}

/// The part lines of an LDraw file; the caller adds the header and footer.
#[wasm_bindgen]
pub fn export_ldraw(
    cells: &[i32],
    width: usize,
    depth: usize,
    layers: usize,
    color_ids: &[i32],
    ldraw_codes: &[i32],
) -> Result<Vec<u8>, JsValue> {
    brickvision_core::export_ldraw(cells, [width, depth, layers], color_ids, ldraw_codes)
        .map_err(code)
}
