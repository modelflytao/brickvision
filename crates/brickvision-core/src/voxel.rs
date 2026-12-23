//! Solid voxelization of closed OBJ models, identical to `voxelizeObjModel` in the original voxelizer.ts.

use crate::obj::{larger, smaller, Vertex};
use crate::{parse_obj, KernelError, Mesh, Progress};

/// Plate height in studs: 3.2 mm / 8 mm.
const PLATE_HEIGHT: f64 = 0.4;
/// Rays are nudged off cell centers so they do not run along shared edges.
const RAY_OFFSET_X: f64 = 1.234e-7;
const RAY_OFFSET_Z: f64 = 2.345e-7;

/// Color ids in `(y * depth + z) * width + x` order; -1 is an empty cell.
#[derive(Debug, PartialEq)]
pub struct Grid {
    pub width: usize,
    pub depth: usize,
    pub layers: usize,
    pub cells: Vec<i32>,
}

/// Give vertices at the same position the same number. -0 equals 0.
fn canonical_vertices(vertices: &[Vertex]) -> Vec<u32> {
    const EMPTY: u32 = u32::MAX;
    let key = |index: usize| vertices[index].map(|value| (value + 0.0).to_bits());
    // Open addressing at most half full; a slot holds the first vertex at its position.
    let mask = (vertices.len() * 2).next_power_of_two() - 1;
    let mut slots = vec![EMPTY; mask + 1];
    (0..vertices.len())
        .map(|index| {
            let bits = key(index);
            let hash = bits.iter().fold(0u64, |hash, part| {
                (hash.rotate_left(5) ^ part).wrapping_mul(0x517c_c1b7_2722_0a95)
            });
            let mut slot = (hash >> 32) as usize & mask;
            loop {
                match slots[slot] {
                    EMPTY => {
                        slots[slot] = index as u32;
                        return index as u32;
                    }
                    first if key(first as usize) == bits => return first,
                    _ => slot = (slot + 1) & mask,
                }
            }
        })
        .collect()
}

/// Whether every edge is used exactly once in each direction. No edge may join a vertex to itself.
fn edges_are_paired(edges: &[[u32; 2]], vertex_count: usize) -> bool {
    // Bucket the edges by their lower vertex, then sort each short bucket by (upper, direction).
    let mut starts = vec![0u32; vertex_count + 1];
    for [a, b] in edges {
        starts[*a.min(b) as usize + 1] += 1;
    }
    for index in 0..vertex_count {
        starts[index + 1] += starts[index];
    }
    let mut next = starts.clone();
    let mut sorted = vec![0u32; edges.len()];
    for &[a, b] in edges {
        let slot = &mut next[a.min(b) as usize];
        sorted[*slot as usize] = a.max(b) << 1 | u32::from(a < b);
        *slot += 1;
    }
    starts.windows(2).all(|range| {
        let bucket = &mut sorted[range[0] as usize..range[1] as usize];
        bucket.sort_unstable();
        bucket.len().is_multiple_of(2)
            && bucket
                .chunks_exact(2)
                .all(|pair| pair[0] & 1 == 0 && pair[1] == pair[0] | 1)
    })
}

/// The model must be a closed, consistently oriented solid with volume.
fn assert_closed(mesh: &Mesh) -> Result<(), KernelError> {
    let origin = mesh.vertices[mesh.faces[0][0] as usize];
    let mut local: Vec<Vertex> = mesh
        .vertices
        .iter()
        .map(|vertex| [0, 1, 2].map(|axis| vertex[axis] - origin[axis]))
        .collect();
    let mut extent = 0.0;
    for offset in local.iter().flatten() {
        if !offset.is_finite() {
            return Err(KernelError::ObjInvalidExtent);
        }
        extent = larger(extent, offset.abs());
    }
    if extent == 0.0 {
        return Err(KernelError::ObjInvalidExtent);
    }
    for value in local.iter_mut().flatten() {
        *value /= extent;
    }

    let ids = canonical_vertices(&mesh.vertices);
    let mut edges: Vec<[u32; 2]> = Vec::with_capacity(mesh.faces.len() * 3);
    let mut volume = 0.0;
    for face in &mesh.faces {
        let corners = face.map(|index| ids[index as usize]);
        for index in 0..3 {
            let edge = [corners[index], corners[(index + 1) % 3]];
            if edge[0] == edge[1] {
                return Err(KernelError::ObjDegenerateEdge);
            }
            edges.push(edge);
        }
        let [a, b, c] = face.map(|index| local[index as usize]);
        volume += a[0] * (b[1] * c[2] - b[2] * c[1])
            + a[1] * (b[2] * c[0] - b[0] * c[2])
            + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    if !edges_are_paired(&edges, mesh.vertices.len()) {
        return Err(KernelError::ObjNotManifold);
    }
    if volume.abs() < 1e-12 {
        return Err(KernelError::ObjZeroVolume);
    }
    Ok(())
}

/// A triangle seen from above, in grid coordinates.
struct Projected {
    a: Vertex,
    b: Vertex,
    c: Vertex,
    determinant: f64,
    min_x: i32,
    max_x: i32,
    min_z: i32,
    max_z: i32,
}

fn project([a, b, c]: [Vertex; 3], width: usize, depth: usize) -> Option<Projected> {
    let determinant = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if determinant.abs() < 1e-12 {
        return None;
    }
    let first = |axis: usize| {
        let low = smaller(smaller(a[axis], b[axis]), c[axis]);
        ((low - 0.5 - 1e-7).ceil() as i32).max(0)
    };
    let last = |axis: usize, size: usize| {
        let high = larger(larger(a[axis], b[axis]), c[axis]);
        ((high - 0.5 + 1e-7).floor() as i32).min(size as i32 - 1)
    };
    Some(Projected {
        determinant,
        min_x: first(0),
        max_x: last(0, width),
        min_z: first(2),
        max_z: last(2, depth),
        a,
        b,
        c,
    })
}

/// Scale a closed model into the given bounds and fill its interior with one color.
/// The caller validates the bounds (128 x 128 x 64, at most 262144 cells).
pub fn voxelize_obj(
    text: &str,
    max_width: usize,
    max_depth: usize,
    max_layers: usize,
    color_id: i32,
    progress: &mut dyn FnMut(u32),
) -> Result<Grid, KernelError> {
    let mut progress = Progress::new(progress);
    let mesh = parse_obj(text)?;
    assert_closed(&mesh)?;
    progress.report(10);

    let mut minimum = [f64::INFINITY; 3];
    let mut maximum = [f64::NEG_INFINITY; 3];
    for vertex in &mesh.vertices {
        for axis in 0..3 {
            minimum[axis] = smaller(minimum[axis], vertex[axis]);
            maximum[axis] = larger(maximum[axis], vertex[axis]);
        }
    }
    let ranges = [0, 1, 2].map(|axis| maximum[axis] - minimum[axis]);
    if ranges
        .iter()
        .any(|range| !range.is_finite() || *range <= 0.0)
    {
        return Err(KernelError::ObjFlat);
    }
    let scale = (max_width as f64 / ranges[0])
        .min(max_depth as f64 / ranges[2])
        .min(max_layers as f64 * PLATE_HEIGHT / ranges[1]);
    let cells_for = |size: f64, limit: usize| ((size - 1e-9).ceil() as usize).min(limit).max(1);
    let width = cells_for(ranges[0] * scale, max_width);
    let depth = cells_for(ranges[2] * scale, max_depth);
    let layers = cells_for(ranges[1] * scale / PLATE_HEIGHT, max_layers);

    let size = [width as f64, layers as f64, depth as f64];
    let normalized: Vec<Vertex> = mesh
        .vertices
        .iter()
        .map(|vertex| {
            [0, 1, 2].map(|axis| (vertex[axis] - minimum[axis]) / ranges[axis] * size[axis])
        })
        .collect();
    let triangles: Vec<Projected> = mesh
        .faces
        .iter()
        .filter_map(|face| project(face.map(|index| normalized[index as usize]), width, depth))
        .collect();
    let mut rows: Vec<Vec<u32>> = vec![Vec::new(); depth];
    for (index, triangle) in triangles.iter().enumerate() {
        for z in triangle.min_z..=triangle.max_z {
            rows[z as usize].push(index as u32);
        }
    }

    let mut cells = vec![-1; width * depth * layers];
    let mut occupied = false;
    let mut columns: Vec<Vec<f64>> = vec![Vec::new(); width];
    // Filled runs of the current row, written layer by layer. Most columns have at most one:
    // `bottoms` and `heights` hold it, and `more` collects the rest as (x, bottom, height).
    let mut bottoms = vec![0u32; width];
    let mut heights = vec![0u32; width];
    let mut more: Vec<(usize, u32, u32)> = Vec::new();
    for (z, row) in rows.iter().enumerate() {
        let pz = z as f64 + 0.5 + RAY_OFFSET_Z;
        for &index in row {
            let Projected { a, b, c, .. } = &triangles[index as usize];
            let triangle = &triangles[index as usize];
            let (u_x, u_z) = (b[2] - c[2], (c[0] - b[0]) * (pz - c[2]));
            let (v_x, v_z) = (c[2] - a[2], (a[0] - c[0]) * (pz - c[2]));
            for x in triangle.min_x..=triangle.max_x {
                let px = f64::from(x) + 0.5 + RAY_OFFSET_X;
                let u = (u_x * (px - c[0]) + u_z) / triangle.determinant;
                let v = (v_x * (px - c[0]) + v_z) / triangle.determinant;
                if u < 0.0 || v < 0.0 || u + v > 1.0 {
                    continue;
                }
                columns[x as usize].push(u * a[1] + v * b[1] + (1.0 - u - v) * c[1]);
            }
        }
        for (x, hits) in columns.iter_mut().enumerate() {
            hits.sort_unstable_by(f64::total_cmp);
            // A hit repeats when it is close to the previous raw hit, not the previous kept one.
            let mut previous = f64::NEG_INFINITY;
            hits.retain(|&hit| (hit - std::mem::replace(&mut previous, hit)).abs() > 1e-8);
            if hits.len() % 2 != 0 {
                return Err(KernelError::ObjUnpairedHits);
            }
            for pair in hits.chunks_exact(2) {
                let bottom = ((pair[0] - 0.5 - 1e-8).ceil() as i32).max(0);
                let top = ((pair[1] - 0.5 + 1e-8).floor() as i32).min(layers as i32 - 1);
                if bottom <= top {
                    let (bottom, height) = (bottom as u32, (top - bottom + 1) as u32);
                    if heights[x] == 0 {
                        (bottoms[x], heights[x]) = (bottom, height);
                    } else {
                        more.push((x, bottom, height));
                    }
                    occupied = true;
                }
            }
            hits.clear();
        }
        for y in 0..layers as u32 {
            let start = (y as usize * depth + z) * width;
            let row = &mut cells[start..start + width];
            for ((cell, &bottom), &height) in row.iter_mut().zip(&bottoms).zip(&heights) {
                // One unsigned comparison covers both ends of the run.
                *cell = if y.wrapping_sub(bottom) < height {
                    color_id
                } else {
                    -1
                };
            }
            for &(x, bottom, height) in &more {
                if y.wrapping_sub(bottom) < height {
                    row[x] = color_id;
                }
            }
        }
        heights.fill(0);
        more.clear();
        progress.advance(10, z + 1, depth);
    }
    if !occupied {
        return Err(KernelError::ObjNothingSampled);
    }
    Ok(Grid {
        width,
        depth,
        layers,
        cells,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const FACES: &str = "f 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8";

    fn cuboid(map: impl Fn([f64; 3]) -> [f64; 3]) -> String {
        let corners = [
            [0., 0., 0.],
            [1., 0., 0.],
            [1., 0., 1.],
            [0., 0., 1.],
            [0., 1., 0.],
            [1., 1., 0.],
            [1., 1., 1.],
            [0., 1., 1.],
        ];
        let lines: Vec<String> = corners
            .into_iter()
            .map(|corner| {
                let [x, y, z] = map(corner);
                format!("v {x} {y} {z}\n")
            })
            .collect();
        lines.concat() + FACES
    }

    fn voxelize(
        text: &str,
        width: usize,
        depth: usize,
        layers: usize,
    ) -> Result<Grid, KernelError> {
        voxelize_obj(text, width, depth, layers, 1, &mut |_| {})
    }

    fn size(grid: &Grid) -> [usize; 3] {
        [grid.layers, grid.depth, grid.width]
    }

    fn count(grid: &Grid) -> usize {
        grid.cells.iter().filter(|&&color| color >= 0).count()
    }

    #[test]
    fn fills_every_cell_of_a_closed_cube() {
        let grid = voxelize(&cuboid(|p| p), 4, 4, 10).unwrap();
        assert_eq!(size(&grid), [10, 4, 4]);
        assert_eq!(grid.cells, vec![1; 160]);
    }

    #[test]
    fn rectangular_solids_use_layer_row_column_order() {
        let grid = voxelize(&cuboid(|[x, y, z]| [x * 2., y, z]), 8, 4, 10).unwrap();
        assert_eq!(size(&grid), [10, 4, 8]);
        assert_eq!(count(&grid), 320);
    }

    #[test]
    fn preserves_physical_aspect_ratio() {
        let grid = voxelize(&cuboid(|p| p), 4, 4, 5).unwrap();
        assert_eq!(size(&grid), [5, 2, 2]);
    }

    #[test]
    fn thin_solids_keep_one_cell() {
        let grid = voxelize(&cuboid(|[x, y, z]| [x * 0.001, y, z]), 4, 4, 10).unwrap();
        assert_eq!(grid.width, 1);
        assert_eq!(count(&grid), 40);
    }

    #[test]
    fn units_and_translation_do_not_matter() {
        let tiny = cuboid(|[x, y, z]| [x * 1e-5 + 1000., y * 1e-5 + 2000., z * 1e-5 + 3000.]);
        assert_eq!(count(&voxelize(&tiny, 4, 4, 10).unwrap()), 160);
    }

    #[test]
    fn concave_prisms_keep_their_missing_quadrant_empty() {
        let polygon = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
        let mut text = String::new();
        for y in 0..2 {
            for [x, z] in polygon {
                text += &format!("v {x} {y} {z}\n");
            }
        }
        text += "f 1 2 3 4 5 6\nf 12 11 10 9 8 7\n";
        for a in 1..=6 {
            let b = a % 6 + 1;
            text += &format!("f {b} {a} {} {}\n", a + 6, b + 6);
        }
        let grid = voxelize(&text, 4, 4, 5).unwrap();
        let at = |y: usize, z: usize, x: usize| grid.cells[(y * grid.depth + z) * grid.width + x];
        assert_eq!(size(&grid), [5, 4, 4]);
        assert_eq!(count(&grid), 60);
        assert_eq!([at(2, 3, 3), at(2, 0, 3), at(2, 3, 0)], [-1, 1, 1]);
    }

    #[test]
    fn negative_zero_and_zero_are_the_same_vertex() {
        // Every face has its own vertices; half of them spell zero as -0.
        let points = [
            "0 0 0", "1 0 0", "1 0 1", "0 0 1", "0 1 0", "1 1 0", "1 1 1", "0 1 1",
        ];
        let mut text = String::new();
        for (index, face) in FACES.lines().enumerate() {
            for corner in face[2..].split(' ') {
                let point = points[corner.parse::<usize>().unwrap() - 1];
                let point = if index % 2 == 0 {
                    point.replace('0', "-0")
                } else {
                    point.into()
                };
                text += &format!("v {point}\n");
            }
            let first = index * 4 + 1;
            text += &format!("f {} {} {} {}\n", first, first + 1, first + 2, first + 3);
        }
        assert_eq!(count(&voxelize(&text, 4, 4, 10).unwrap()), 160);
    }

    #[test]
    fn rejects_models_that_are_not_closed_solids() {
        let open = "v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3";
        assert_eq!(
            voxelize(open, 4, 4, 4).err(),
            Some(KernelError::ObjNotManifold)
        );
        let flipped = cuboid(|p| p).replace("f 1 4 3 2", "f 1 2 3 4");
        assert_eq!(
            voxelize(&flipped, 4, 4, 4).err(),
            Some(KernelError::ObjNotManifold)
        );
        let flat = "v 0 0 0\nv 1 0 0\nv 0 0 1\nf 1 2 3\nf 3 2 1";
        assert_eq!(
            voxelize(flat, 4, 4, 4).err(),
            Some(KernelError::ObjZeroVolume)
        );
        assert_eq!(
            voxelize("", 4, 4, 4).err(),
            Some(KernelError::ObjNoGeometry)
        );
    }

    #[test]
    fn progress_is_monotonic_and_ends_at_one_hundred() {
        let mut seen = Vec::new();
        voxelize_obj(&cuboid(|p| p), 4, 4, 10, 1, &mut |value| seen.push(value)).unwrap();
        assert_eq!(seen.last(), Some(&100));
        assert!(seen.windows(2).all(|pair| pair[0] < pair[1]));
    }
}
