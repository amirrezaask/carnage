use crate::math::Dice;

pub struct Weather {
    pub sky: usize,
    pub rain: f32,
    pub mist: f32,
    pub flash: f32,
    pub wind: f32,
    target_wind: f32,
    change: f32,
    strike: f32,
    flash_age: f32,
    dice: Dice,
}

impl Weather {
    pub fn new(seed: u32) -> Self {
        Self {
            sky: 3,
            rain: 0.78,
            mist: 0.26,
            wind: 0.14,
            target_wind: 0.14,
            flash: 0.,
            change: 14.,
            strike: 4.,
            flash_age: 1.5,
            dice: Dice::new(seed ^ 0x9df6_29db),
        }
    }
    // Keep routes fixed during a reveal, with a buffer on either side.
    pub(crate) fn dark(&self) -> bool {
        self.flash_age >= 1.4 && (self.sky != 3 || self.strike > 0.4)
    }

    pub fn advance(&mut self, dt: f32) {
        self.change -= dt;
        if self.change <= 0. {
            self.sky = (self.sky + 1 + self.dice.roll(3) as usize) % 4;
            self.change = self.dice.range(12., 38.);
            self.target_wind = self.dice.range(-0.45, 0.58);
            self.strike = self.dice.range(1., 4.);
        }
        let blend = 1. - (-dt * 0.55).exp();
        self.rain += ([0., 0.23, 0.78, 1.][self.sky] - self.rain) * blend;
        self.mist += ([1., 0.50, 0.26, 0.45][self.sky] - self.mist) * blend;
        self.wind += (self.target_wind - self.wind) * blend;
        self.flash_age = (self.flash_age + dt).min(1.5);
        self.strike -= dt;
        if self.sky == 3 && self.strike <= 0. {
            self.flash_age = 0.;
            self.strike = self.dice.range(5., 11.);
        }
        // A single hard attack, cold daylight, then a soft return to darkness.
        // Evaluating from elapsed seconds keeps the one-second reveal independent
        // of display refresh, including on the last frame of a storm.
        let peak = 1. - 0.12 * (self.flash_age / 0.13).min(1.);
        let fade = ((self.flash_age - 0.52) / 0.48).clamp(0., 1.);
        self.flash = peak * (1. - fade * fade * (3. - 2. * fade));
    }
}
