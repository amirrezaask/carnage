use std::ops::{Add, AddAssign, Mul, Sub, SubAssign};

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct V {
    pub x: f32,
    pub y: f32,
}

pub const fn v(x: f32, y: f32) -> V {
    V { x, y }
}

impl V {
    pub const X: Self = v(1., 0.);
    pub const ZERO: Self = v(0., 0.);
    pub fn dot(self, b: Self) -> f32 {
        self.x * b.x + self.y * b.y
    }
    pub fn sq(self) -> f32 {
        self.dot(self)
    }
    pub fn len(self) -> f32 {
        self.sq().sqrt()
    }
    pub fn unit(self) -> Self {
        self * self.len().max(1e-6).recip()
    }
    pub fn turn(self, a: f32) -> Self {
        let (s, c) = a.sin_cos();
        v(self.x * c - self.y * s, self.x * s + self.y * c)
    }
    pub fn perp(self) -> Self {
        v(-self.y, self.x)
    }
    pub fn limit(self, w: f32) -> Self {
        v(self.x.clamp(-w, w), self.y.clamp(-w, w))
    }
}
impl Add for V {
    type Output = Self;
    fn add(self, r: Self) -> Self {
        v(self.x + r.x, self.y + r.y)
    }
}
impl AddAssign for V {
    fn add_assign(&mut self, r: Self) {
        *self = *self + r;
    }
}
impl Sub for V {
    type Output = Self;
    fn sub(self, r: Self) -> Self {
        v(self.x - r.x, self.y - r.y)
    }
}
impl SubAssign for V {
    fn sub_assign(&mut self, r: Self) {
        *self = *self - r;
    }
}
impl Mul<f32> for V {
    type Output = Self;
    fn mul(self, r: f32) -> Self {
        v(self.x * r, self.y * r)
    }
}

/// Repeatable gameplay variation. Weather and combat use independent streams.
pub struct Dice(u32);
impl Dice {
    pub fn new(seed: u32) -> Self {
        Self(seed.max(1))
    }
    pub fn roll(&mut self, count: u32) -> u32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0 % count
    }
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.roll(1 << 24) as f32 / 16777216.
    }
}
