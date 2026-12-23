//! LDraw part lines, identical to the body written by the original ldraw.ts.

use crate::KernelError;

/// Stud spacing and plate height in LDraw units.
const STUD: usize = 20;
const PLATE: usize = 8;
const LINE_END: &[u8] = b"\r\n";
const LAYER_END: &[u8] = b"0 STEP\r\n";
const UNMAPPED: u16 = u16::MAX;

/// Text in a buffer of fixed size. Copying the whole buffer and dropping the unused end is much
/// faster than copying a short run of variable length.
#[derive(Clone, Copy)]
struct Piece<const SIZE: usize> {
    bytes: [u8; SIZE],
    length: usize,
}

impl<const SIZE: usize> Piece<SIZE> {
    fn new(parts: &[&str]) -> Self {
        let text = parts.concat();
        let mut bytes = [0; SIZE];
        bytes[..text.len()].copy_from_slice(text.as_bytes());
        Self {
            bytes,
            length: text.len(),
        }
    }

    #[inline(always)]
    fn append_to(&self, text: &mut Vec<u8>) {
        let end = text.len() + self.length;
        text.extend_from_slice(&self.bytes);
        text.truncate(end);
    }
}

/// One part line per brick and `0 STEP` between layers, separated by CRLF without a final
/// line end. `size` is width, depth and layers; `colors` pairs with `codes`.
pub fn export_ldraw(
    cells: &[i32],
    [width, depth, layers]: [usize; 3],
    colors: &[i32],
    codes: &[i32],
) -> Result<Vec<u8>, KernelError> {
    if cells.is_empty()
        || cells.len() != width * depth * layers
        || colors.len() != codes.len()
        || colors.len() >= UNMAPPED as usize
        || colors.iter().any(|&color| color < 0)
    {
        return Err(KernelError::GridSize);
    }
    let highest = colors.iter().max().map_or(0, |&color| color as usize);
    let mut entries = vec![UNMAPPED; highest + 1];
    for (entry, &color) in colors.iter().enumerate() {
        entries[color as usize] = entry as u16;
    }
    // A line is a color, a column and a row piece. The longest code, -2147483648, needs 14 bytes.
    let starts: Vec<Piece<16>> = codes
        .iter()
        .map(|code| Piece::new(&["1 ", &code.to_string(), " "]))
        .collect();
    let columns: Vec<Piece<16>> = (0..width)
        .map(|x| Piece::new(&[&(x * STUD).to_string()]))
        .collect();
    let bricks = cells.iter().filter(|&&color| color != -1).count();
    let mut text = Vec::with_capacity(bricks * 56 + layers * LAYER_END.len() + 80);
    for (layer, cells) in cells.chunks_exact(width * depth).enumerate() {
        if layer > 0 {
            text.extend_from_slice(LAYER_END);
        }
        let sign = if layer > 0 { " -" } else { " " };
        let y = (layer * PLATE).to_string();
        for (row, cells) in cells.chunks_exact(width).enumerate() {
            let z = (row * STUD).to_string();
            let row_end: Piece<64> =
                Piece::new(&[sign, &y, " ", &z, " 1 0 0 0 1 0 0 0 1 3024.dat\r\n"]);
            for (column, &color) in columns.iter().zip(cells) {
                if color == -1 {
                    continue;
                }
                let entry = entries.get(color as usize).copied().unwrap_or(UNMAPPED);
                let start = starts
                    .get(entry as usize)
                    .ok_or(KernelError::UnmappedColor)?;
                start.append_to(&mut text);
                column.append_to(&mut text);
                row_end.append_to(&mut text);
            }
        }
    }
    text.truncate(text.len().saturating_sub(LINE_END.len()));
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    const TAIL: &str = "1 0 0 0 1 0 0 0 1 3024.dat";

    fn export(cells: &[i32], size: [usize; 3]) -> Result<String, KernelError> {
        export_ldraw(cells, size, &[7, 100_015], &[0, 15])
            .map(|bytes| String::from_utf8(bytes).unwrap())
    }

    #[test]
    fn writes_rows_in_layer_row_column_order() {
        let text = export(&[7, -1, 100_015, 7, -1, 7, -1, -1], [2, 2, 2]).unwrap();
        let expected = [
            format!("1 0 0 0 0 {TAIL}"),
            format!("1 15 0 0 20 {TAIL}"),
            format!("1 0 20 0 20 {TAIL}"),
            "0 STEP".to_string(),
            format!("1 0 20 -8 0 {TAIL}"),
        ];
        assert_eq!(text, expected.join("\r\n"));
    }

    #[test]
    fn writes_zero_not_negative_zero_for_the_first_layer() {
        assert_eq!(export(&[7], [1, 1, 1]), Ok(format!("1 0 0 0 0 {TAIL}")));
    }

    #[test]
    fn separates_layers_with_step() {
        // Empty layers keep their separator, and nothing follows the last layer.
        assert_eq!(
            export(&[7, -1, -1], [1, 1, 3]),
            Ok(format!("1 0 0 0 0 {TAIL}\r\n0 STEP\r\n0 STEP"))
        );
    }

    #[test]
    fn writes_the_largest_coordinates() {
        let mut cells = vec![-1; 128 * 128 * 16];
        *cells.last_mut().unwrap() = 100_015;
        let text = export(&cells, [128, 128, 16]).unwrap();
        assert!(text.ends_with(&format!("\r\n1 15 2540 -120 2540 {TAIL}")));
    }

    #[test]
    fn rejects_unmapped_colors() {
        for color in [8, 100_016, i32::MAX, -2, i32::MIN] {
            assert_eq!(
                export(&[7, color], [2, 1, 1]),
                Err(KernelError::UnmappedColor)
            );
        }
    }

    #[test]
    fn rejects_inconsistent_sizes() {
        assert_eq!(export(&[7], [2, 1, 1]), Err(KernelError::GridSize));
        assert_eq!(export(&[], [0, 1, 1]), Err(KernelError::GridSize));
        assert_eq!(
            export_ldraw(&[7], [1, 1, 1], &[7], &[]),
            Err(KernelError::GridSize)
        );
    }
}
