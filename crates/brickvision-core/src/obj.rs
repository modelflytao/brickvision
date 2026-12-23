//! OBJ geometry parsing, identical to `parseObjModel` in the original voxelizer.ts.
//! Only `v` and `f` records are read; every other record is ignored.

use crate::KernelError;

const MAX_VERTICES: usize = 60_000;
/// Applies to polygons and, after triangulation, to triangles.
const MAX_FACES: usize = 20_000;
const MAX_COORDINATE: f64 = 1e9;
const MAX_SAFE_INTEGER: u64 = (1 << 53) - 1;

pub type Vertex = [f64; 3];
type Point = [f64; 2];

#[derive(Debug, PartialEq)]
pub struct Mesh {
    pub vertices: Vec<Vertex>,
    pub faces: Vec<[u32; 3]>,
}

/// The characters JavaScript treats as white space in `trim` and `\s`.
fn is_space(character: char) -> bool {
    matches!(character,
        '\t'..='\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}'
        | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
}

/// Decimal or scientific notation; anything else becomes NaN.
fn number(token: &str) -> f64 {
    token.parse().unwrap_or(f64::NAN)
}

/// Resolve one face corner. Positive references may point past the vertices read so far.
fn corner(token: &str, vertex_count: usize) -> Result<u32, KernelError> {
    let bytes = token.as_bytes();
    let negative = bytes.first() == Some(&b'-');
    let mut value = 0u64;
    let mut length = 0;
    for &byte in &bytes[usize::from(negative)..] {
        match byte {
            b'0'..=b'9' => value = (value * 10 + u64::from(byte - b'0')).min(MAX_SAFE_INTEGER + 1),
            b'/' => break,
            _ => return Err(KernelError::ObjIndexInvalid),
        }
        length += 1;
    }
    if length == 0 || value == 0 || value > MAX_SAFE_INTEGER {
        return Err(KernelError::ObjIndexInvalid);
    }
    if !negative {
        return Ok(u32::try_from(value - 1).unwrap_or(u32::MAX));
    }
    (vertex_count as u64)
        .checked_sub(value)
        .map(|index| index as u32)
        .ok_or(KernelError::ObjIndexOutOfRange)
}

/// Splits text into lines of tokens in one pass, dropping comments.
struct Lines<'a> {
    text: &'a str,
    position: usize,
}

impl<'a> Lines<'a> {
    /// The size of the white space character at `position`, or `None` for any other byte.
    fn space_at(&self, position: usize) -> Option<usize> {
        let byte = self.text.as_bytes()[position];
        if byte < 0x80 {
            return is_space(byte as char).then_some(1);
        }
        // `get` is `None` inside a multi-byte character, which is then part of a token.
        let character = self.text.get(position..)?.chars().next()?;
        is_space(character).then_some(character.len_utf8())
    }

    /// Replace `tokens` with those of the next line; false at the end of the text.
    fn next_line(&mut self, tokens: &mut Vec<&'a str>) -> bool {
        tokens.clear();
        let bytes = self.text.as_bytes();
        if self.position >= bytes.len() {
            return false;
        }
        let mut position = self.position;
        'line: while position < bytes.len() {
            // Skip white space up to the next token, comment or line end.
            match bytes[position] {
                b'\n' => break,
                b'#' => {
                    let rest = &bytes[position..];
                    position += rest
                        .iter()
                        .position(|&byte| byte == b'\n')
                        .unwrap_or(rest.len());
                    break;
                }
                _ => {}
            }
            if let Some(size) = self.space_at(position) {
                position += size;
                continue;
            }
            let start = position;
            while position < bytes.len() {
                let byte = bytes[position];
                let plain = byte > b'#' && byte < 0x80;
                if !plain && (byte == b'#' || self.space_at(position).is_some()) {
                    tokens.push(&self.text[start..position]);
                    continue 'line;
                }
                position += 1;
            }
            tokens.push(&self.text[start..]);
        }
        self.position = position + 1;
        true
    }
}

pub fn parse_obj(text: &str) -> Result<Mesh, KernelError> {
    let mut vertices: Vec<Vertex> = Vec::new();
    // Polygon corners, with the end offset of each polygon.
    let mut corners: Vec<u32> = Vec::new();
    let mut ends: Vec<usize> = Vec::new();
    let mut tokens: Vec<&str> = Vec::new();
    let mut lines = Lines { text, position: 0 };
    while lines.next_line(&mut tokens) {
        match tokens.first() {
            Some(&"v") => {
                if !(4..=8).contains(&tokens.len()) {
                    return Err(KernelError::ObjVertexFormat);
                }
                let mut point = [number(tokens[1]), number(tokens[2]), number(tokens[3])];
                if point
                    .iter()
                    .any(|value| !value.is_finite() || value.abs() > MAX_COORDINATE)
                {
                    return Err(KernelError::ObjVertexNotFinite);
                }
                if tokens.len() == 5 {
                    let weight = number(tokens[4]);
                    if !weight.is_finite() || weight == 0.0 {
                        return Err(KernelError::ObjWeight);
                    }
                    point = point.map(|value| value / weight);
                }
                vertices.push(point);
                if vertices.len() > MAX_VERTICES {
                    return Err(KernelError::ObjTooManyVertices);
                }
            }
            Some(&"f") => {
                if !(4..=257).contains(&tokens.len()) {
                    return Err(KernelError::ObjFaceCorners);
                }
                for token in &tokens[1..] {
                    corners.push(corner(token, vertices.len())?);
                }
                ends.push(corners.len());
                if ends.len() > MAX_FACES {
                    return Err(KernelError::ObjTooManyFaces);
                }
            }
            _ => {}
        }
    }
    if vertices.is_empty() || ends.is_empty() {
        return Err(KernelError::ObjNoGeometry);
    }

    let mut faces = Vec::with_capacity(ends.len());
    let mut scratch = Scratch::default();
    let mut start = 0;
    for end in ends {
        let face = &corners[start..end];
        start = end;
        if face.iter().any(|&index| index as usize >= vertices.len()) {
            return Err(KernelError::ObjIndexOutOfRange);
        }
        if is_well_formed(face, &vertices) {
            faces.push([face[0], face[1], face[2]]);
        } else {
            triangulate(face, &vertices, &mut scratch, &mut faces)?;
        }
        if faces.len() > MAX_FACES {
            return Err(KernelError::ObjTooManyTriangles);
        }
    }
    Ok(Mesh { vertices, faces })
}

/// `f64::max` for ordered values; compiles to a comparison instead of a library call.
pub fn larger(a: f64, b: f64) -> f64 {
    if b > a {
        b
    } else {
        a
    }
}

pub fn smaller(a: f64, b: f64) -> f64 {
    if b < a {
        b
    } else {
        a
    }
}

/// Scaled, compensated Euclidean length, as V8 computes `Math.hypot`.
fn length(vector: Vertex) -> f64 {
    let largest = vector
        .iter()
        .fold(0.0, |max, value| larger(max, value.abs()));
    if largest == 0.0 {
        return 0.0;
    }
    let (mut sum, mut compensation) = (0.0, 0.0);
    for value in vector {
        let ratio = value.abs() / largest;
        let summand = ratio * ratio - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * largest
}

fn cross(a: Point, b: Point, c: Point) -> f64 {
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

/// Buffers reused by every polygon.
#[derive(Default)]
struct Scratch {
    local: Vec<Vertex>,
    points: Vec<Point>,
    remaining: Vec<usize>,
}

/// Whether a triangle is so far from degenerate that every check in `triangulate` must pass.
///
/// Scaled to unit extent, its normal is longer than 1e-3. Rounding errors near 1e-15 then cannot
/// reach the planarity limit (1e-7), and its largest projected area exceeds 5e-4 (limit 1e-10).
fn is_well_formed(face: &[u32], vertices: &[Vertex]) -> bool {
    let &[a, b, c] = face else { return false };
    if a == b || b == c || a == c {
        return false;
    }
    let origin = vertices[a as usize];
    let offset = |index: u32| {
        let vertex = vertices[index as usize];
        [0, 1, 2].map(|axis| vertex[axis] - origin[axis])
    };
    let squared = |[x, y, z]: Vertex| x * x + y * y + z * z;
    let (p, q) = (offset(b), offset(c));
    let normal = [
        p[1] * q[2] - p[2] * q[1],
        p[2] * q[0] - p[0] * q[2],
        p[0] * q[1] - p[1] * q[0],
    ];
    let extent = larger(squared(p), squared(q));
    (1e-60..1e60).contains(&extent) && squared(normal) > 1e-6 * extent * extent
}

/// Validate one planar polygon and append its triangles by ear clipping.
fn triangulate(
    face: &[u32],
    vertices: &[Vertex],
    scratch: &mut Scratch,
    faces: &mut Vec<[u32; 3]>,
) -> Result<(), KernelError> {
    const EPSILON: f64 = 1e-10;
    let Scratch {
        local,
        points,
        remaining,
    } = scratch;
    let count = face.len();
    if (1..count).any(|index| face[..index].contains(&face[index])) {
        return Err(KernelError::ObjRepeatedCorner);
    }

    let origin = vertices[face[0] as usize];
    local.clear();
    local.extend(face.iter().map(|&index| {
        let vertex = vertices[index as usize];
        [0, 1, 2].map(|axis| vertex[axis] - origin[axis])
    }));
    let mut extent = 0.0f64;
    for &offset in local.iter() {
        if offset.iter().any(|value| !value.is_finite()) {
            return Err(KernelError::ObjZeroExtentFace);
        }
        extent = larger(extent, length(offset));
    }
    if !extent.is_finite() || extent == 0.0 {
        return Err(KernelError::ObjZeroExtentFace);
    }
    for point in local.iter_mut() {
        *point = point.map(|value| value / extent);
    }

    let mut normal = [0.0; 3];
    for index in 0..count {
        let (a, b) = (local[index], local[(index + 1) % count]);
        normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
        normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
        normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    let normal_length = length(normal);
    if normal_length < 1e-12 {
        return Err(KernelError::ObjDegenerateFace);
    }
    for point in local.iter() {
        let distance = normal[0] * point[0] + normal[1] * point[1] + normal[2] * point[2];
        if distance.abs() / normal_length > 1e-7 {
            return Err(KernelError::ObjNonPlanar);
        }
    }

    // Project along the first dominant axis of the normal.
    let mut dominant = 0;
    for axis in 1..3 {
        if normal[axis].abs() > normal[dominant].abs() {
            dominant = axis;
        }
    }
    let (first, second) = [(1, 2), (0, 2), (0, 1)][dominant];
    points.clear();
    points.extend(local.iter().map(|point| [point[first], point[second]]));

    for a in 0..count {
        let next_a = (a + 1) % count;
        for b in a + 1..count {
            let next_b = (b + 1) % count;
            if next_a == b || next_b == a {
                continue;
            }
            let (p, q, r, s) = (points[a], points[next_a], points[b], points[next_b]);
            if cross(p, q, r) * cross(p, q, s) < -EPSILON * EPSILON
                && cross(r, s, p) * cross(r, s, q) < -EPSILON * EPSILON
            {
                return Err(KernelError::ObjSelfIntersecting);
            }
        }
    }

    let mut area = 0.0;
    for index in 0..count {
        let (point, next) = (points[index], points[(index + 1) % count]);
        area = area + point[0] * next[1] - next[0] * point[1];
    }
    let orientation = if area == 0.0 { 0.0 } else { area.signum() };

    remaining.clear();
    remaining.extend(0..count);
    while remaining.len() > 3 {
        let size = remaining.len();
        let ear = (0..size).find(|&index| {
            let a = remaining[(index + size - 1) % size];
            let b = remaining[index];
            let c = remaining[(index + 1) % size];
            let (pa, pb, pc) = (points[a], points[b], points[c]);
            cross(pa, pb, pc) * orientation > EPSILON
                && !remaining.iter().any(|&other| {
                    let point = points[other];
                    other != a
                        && other != b
                        && other != c
                        && cross(pa, pb, point) * orientation >= -EPSILON
                        && cross(pb, pc, point) * orientation >= -EPSILON
                        && cross(pc, pa, point) * orientation >= -EPSILON
                })
        });
        let index = ear.ok_or(KernelError::ObjUntriangulable)?;
        faces.push([
            face[remaining[(index + size - 1) % size]],
            face[remaining[index]],
            face[remaining[(index + 1) % size]],
        ]);
        remaining.remove(index);
    }
    let [a, b, c] = [remaining[0], remaining[1], remaining[2]];
    if cross(points[a], points[b], points[c]).abs() <= EPSILON {
        return Err(KernelError::ObjDegenerateTriangle);
    }
    faces.push([face[a], face[b], face[c]]);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const QUAD: &str = "v 0 0 0\nv 1 0 0\nv 1 0 1\nv 0 0 1\n";

    #[test]
    fn negative_references_and_quads_are_supported() {
        let mesh = parse_obj(&format!("{QUAD}f -4 -3 -2 -1")).unwrap();
        assert_eq!(mesh, parse_obj(&format!("{QUAD}f 1 2 3 4")).unwrap());
        assert_eq!(mesh.vertices.len(), 4);
        assert_eq!(mesh.faces.len(), 2);
    }

    #[test]
    fn accepts_bom_crlf_tabs_comments_and_exponents() {
        let messy = "\u{feff}v\t0 -0 0.0 # origin\r\n v 1.0e0 0 0\r\nv +1 0 10E-1\r\nv\u{a0}0 .0 1.\r\n\tf 1/1/1 2//2 3/3 4 # base \r\n\r\n";
        assert_eq!(parse_obj(messy), parse_obj(&format!("{QUAD}f 1 2 3 4")));
    }

    #[test]
    fn rejects_hexadecimal_and_infinite_coordinates() {
        for value in [
            "0x10", "inf", "Infinity", "nan", "NaN", "1e10", "1_0", "1e", ".",
        ] {
            assert_eq!(
                parse_obj(&format!("v {value} 0 0")),
                Err(KernelError::ObjVertexNotFinite),
                "{value}"
            );
        }
    }

    #[test]
    fn homogeneous_weights_scale_the_point() {
        let mesh = parse_obj("v 2 4 6 2\nv 1 0 0\nv 0 1 0\nf 1 2 3").unwrap();
        assert_eq!(mesh.vertices[0], [1.0, 2.0, 3.0]);
        for weight in ["0", "x", "inf"] {
            assert_eq!(
                parse_obj(&format!("v 1 1 1 {weight}")),
                Err(KernelError::ObjWeight)
            );
        }
        // Six or seven numbers are vertex colors, not weights.
        assert!(parse_obj("v 1 1 1 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3").is_ok());
    }

    #[test]
    fn rejects_nonplanar_and_degenerate_polygons() {
        assert_eq!(
            parse_obj("v 0 0 0\nv 1 0 0\nv 1 1 1\nv 0 0 1\nf 1 2 3 4"),
            Err(KernelError::ObjNonPlanar)
        );
        assert_eq!(
            parse_obj("v 0 0 0\nv 1 0 0\nv 2 0 0\nf 1 2 3"),
            Err(KernelError::ObjDegenerateFace)
        );
    }

    #[test]
    fn enforces_vertex_and_face_limits() {
        assert_eq!(
            parse_obj(&"v 0 0 0\n".repeat(MAX_VERTICES + 1)),
            Err(KernelError::ObjTooManyVertices)
        );
        assert_eq!(
            parse_obj(&format!("{QUAD}{}", "f 1 2 3\n".repeat(MAX_FACES + 1))),
            Err(KernelError::ObjTooManyFaces)
        );
        assert_eq!(
            parse_obj(&format!(
                "{QUAD}{}",
                "f 1 2 3 4\n".repeat(MAX_FACES / 2 + 1)
            )),
            Err(KernelError::ObjTooManyTriangles)
        );
    }

    #[test]
    fn the_triangle_shortcut_never_accepts_what_the_full_check_rejects() {
        let mut state = 7u32;
        let mut random = || {
            state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            f64::from(state) / 2f64.powi(32) - 0.5
        };
        let (mut accepted, mut rejected) = (0, 0);
        for round in 0..200_000 {
            // Flatten ever more strongly towards a line, at very different scales and offsets.
            let flat = 10f64.powi(-(round % 14));
            let scale = 10f64.powi(round % 17 - 8);
            let shift = random() * 10f64.powi(round % 9 - 4);
            let along = [random(), random(), random()];
            let vertices: Vec<Vertex> = (0..3)
                .map(|_| {
                    let position = random();
                    along.map(|value| (value * position + random() * flat) * scale + shift)
                })
                .collect();
            let (mut scratch, mut faces) = (Scratch::default(), Vec::new());
            let full = triangulate(&[0, 1, 2], &vertices, &mut scratch, &mut faces);
            if is_well_formed(&[0, 1, 2], &vertices) {
                assert_eq!((full, faces), (Ok(()), vec![[0, 1, 2]]), "{vertices:?}");
                accepted += 1;
            } else if full.is_err() {
                rejected += 1;
            }
        }
        assert!(
            accepted > 10_000 && rejected > 10_000,
            "{accepted} {rejected}"
        );
    }

    #[test]
    fn overflowing_weights_are_an_error_not_a_panic() {
        assert_eq!(
            parse_obj("v 1e9 1 1 1e-320\nv 1 0 0\nv 0 1 0\nf 1 2 3"),
            Err(KernelError::ObjZeroExtentFace)
        );
    }
}
