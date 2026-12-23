/// Reports whole percentages, each at most once, so a job makes at most 101 calls.
pub struct Progress<'a> {
    callback: &'a mut dyn FnMut(u32),
    last: Option<u32>,
}

impl<'a> Progress<'a> {
    pub fn new(callback: &'a mut dyn FnMut(u32)) -> Self {
        Self {
            callback,
            last: None,
        }
    }

    pub fn report(&mut self, percent: u32) {
        let percent = percent.min(100);
        if self.last.is_none_or(|last| percent > last) {
            self.last = Some(percent);
            (self.callback)(percent);
        }
    }

    /// Map `done` of `total` onto the range `from..=100`.
    pub fn advance(&mut self, from: u32, done: usize, total: usize) {
        self.report(from + ((100 - from) as usize * done / total.max(1)) as u32);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repeats_and_regressions_are_dropped() {
        let mut seen = Vec::new();
        let mut callback = |value| seen.push(value);
        let mut progress = Progress::new(&mut callback);
        for value in [0, 0, 5, 3, 100, 250] {
            progress.report(value);
        }
        assert_eq!(seen, [0, 5, 100]);
    }
}
