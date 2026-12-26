//! Turns pack text and guide HTML into plain readable text.

/// Removes `§` colour codes and replaces `{kind:mod:id|Label}` placeholders with readable words.
pub fn clean(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find(['§', '{']) {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        if let Some(after) = rest.strip_prefix('§') {
            let mut chars = after.chars();
            chars.next();
            rest = chars.as_str();
        } else if let Some(end) = rest.find('}') {
            let body = &rest[1..end];
            match body.split_once('|') {
                Some((_, label)) => out.push_str(label),
                None => out.push_str(&title_case(body.rsplit([':', '/']).next().unwrap_or(body))),
            }
            rest = &rest[end + 1..];
        } else {
            break;
        }
    }
    out.push_str(rest);
    out
}

/// `arcane_might` becomes `Arcane Might`.
pub fn title_case(id: &str) -> String {
    id.split('_')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut c = w.chars();
            c.next()
                .map(|f| f.to_uppercase().collect::<String>() + c.as_str())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn html_to_text(html: &str) -> String {
    let mut out = String::new();
    let mut rest = html;
    while let Some(i) = rest.find('<') {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        let hidden = ["script", "style"]
            .into_iter()
            .find(|t| rest[1..].starts_with(t));
        let end = match hidden {
            Some(t) => {
                let close = format!("</{t}>");
                rest.find(&close).map(|p| p + close.len())
            }
            None => rest.find('>').map(|p| p + 1),
        };
        let Some(end) = end else {
            rest = "";
            break;
        };
        // Inline tags sit inside words, so only the others separate text.
        let name = rest[1..end]
            .trim_start_matches('/')
            .trim_end_matches('>')
            .split([' ', '/'])
            .next()
            .unwrap_or("");
        if !matches!(
            name,
            "b" | "i" | "em" | "strong" | "code" | "a" | "span" | "small"
        ) {
            out.push(' ');
        }
        rest = &rest[end..];
    }
    out.push_str(rest);
    decode_entities(&out)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn decode_entities(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        let decoded = rest
            .find(';')
            .filter(|&e| e < 12)
            .and_then(|e| entity(&rest[1..e]).map(|c| (c, e)));
        match decoded {
            Some((c, e)) => {
                out.push(c);
                rest = &rest[e + 1..];
            }
            None => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

fn entity(name: &str) -> Option<char> {
    if let Some(n) = name.strip_prefix('#') {
        let code = match n.strip_prefix(['x', 'X']) {
            Some(h) => u32::from_str_radix(h, 16).ok()?,
            None => n.parse().ok()?,
        };
        return char::from_u32(code);
    }
    Some(match name {
        "amp" => '&',
        "lt" => '<',
        "gt" => '>',
        "quot" => '"',
        "nbsp" => ' ',
        "times" => '×',
        "middot" => '·',
        "rarr" => '→',
        "ndash" => '–',
        "mdash" => '—',
        "rsquo" => '’',
        "hellip" => '…',
        _ => return None,
    })
}

/// Lower case without accents. Always one character out per character in,
/// so positions in the folded text match the original.
pub fn fold(s: &str) -> String {
    s.chars().map(fold_char).collect()
}

fn fold_char(c: char) -> char {
    match c.to_lowercase().next().unwrap_or(c) {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ā' => 'a',
        'ç' | 'ć' | 'č' => 'c',
        'è' | 'é' | 'ê' | 'ë' | 'ē' => 'e',
        'ì' | 'í' | 'î' | 'ï' | 'ī' => 'i',
        'ñ' => 'n',
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' | 'ō' => 'o',
        'ù' | 'ú' | 'û' | 'ü' | 'ū' => 'u',
        'ý' | 'ÿ' => 'y',
        '’' | '‘' => '\'',
        l => l,
    }
}
