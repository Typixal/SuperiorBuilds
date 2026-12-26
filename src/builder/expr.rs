//! Reads the arithmetic in weapon part files, such as `[material.hardness]*0.6 + 2`.

/// `None` when the text is not valid arithmetic. `var` looks up `[names]`.
pub fn eval(text: &str, var: &dyn Fn(&str) -> f64) -> Option<f64> {
    let mut p = Parser { rest: text, var };
    let v = p.sum()?;
    p.peek().is_none().then_some(v)
}

struct Parser<'a> {
    rest: &'a str,
    var: &'a dyn Fn(&str) -> f64,
}

impl Parser<'_> {
    fn peek(&mut self) -> Option<char> {
        self.rest = self.rest.trim_start();
        self.rest.chars().next()
    }

    fn take(&mut self, c: char) -> bool {
        let found = self.peek() == Some(c);
        if found {
            self.rest = &self.rest[c.len_utf8()..];
        }
        found
    }

    fn sum(&mut self) -> Option<f64> {
        let mut v = self.product()?;
        loop {
            if self.take('+') {
                v += self.product()?;
            } else if self.take('-') {
                v -= self.product()?;
            } else {
                return Some(v);
            }
        }
    }

    fn product(&mut self) -> Option<f64> {
        let mut v = self.signed()?;
        loop {
            if self.take('*') {
                v *= self.signed()?;
            } else if self.take('/') {
                v /= self.signed()?;
            } else {
                return Some(v);
            }
        }
    }

    fn signed(&mut self) -> Option<f64> {
        if self.take('-') {
            return Some(-self.signed()?);
        }
        self.take('+');
        let v = self.atom()?;
        if self.take('^') {
            // Below zero these formulas have no real result, and the bonus does not apply.
            return Some(v.max(0.0).powf(self.signed()?));
        }
        Some(v)
    }

    fn atom(&mut self) -> Option<f64> {
        if self.take('(') {
            let v = self.sum()?;
            return self.take(')').then_some(v);
        }
        if self.take('[') {
            let (name, rest) = self.rest.split_once(']')?;
            self.rest = rest;
            return Some((self.var)(name));
        }
        let digits = |c: char| c.is_ascii_digit() || c == '.';
        if self.peek()?.is_ascii_alphabetic() {
            return self.function();
        }
        let end = self.rest.find(|c| !digits(c)).unwrap_or(self.rest.len());
        let (number, rest) = self.rest.split_at(end);
        self.rest = rest;
        number.parse().ok()
    }

    fn function(&mut self) -> Option<f64> {
        let (name, rest) = self.rest.split_once('(')?;
        let name = name.trim();
        self.rest = rest;
        let a = self.sum()?;
        let v = match name {
            "min" | "max" => {
                if !self.take(',') {
                    return None;
                }
                let b = self.sum()?;
                if name == "min" {
                    a.min(b)
                } else {
                    a.max(b)
                }
            }
            "floor" => a.floor(),
            "ceil" => a.ceil(),
            _ => return None,
        };
        self.take(')').then_some(v)
    }
}
