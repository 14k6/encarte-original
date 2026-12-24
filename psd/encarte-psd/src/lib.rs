//! Leitor de PSD do Encarte Studio Pro.
//!
//! Usa as bibliotecas do PhotoCraft para abrir o arquivo, listar as camadas e desenhar a arte
//! com parte delas escondida (`render`) ou sozinha em fundo transparente (`isolate`).
use photocraft_compose as compose;
use photocraft_doc::text::TextAlign;
use photocraft_doc::{Document, Layer, LayerContent};
use photocraft_geom::Rect;
use serde_json::{Value, json};
use std::collections::HashSet;

pub struct Psd {
    doc: Document,
    /// Perfil de cor do arquivo para sRGB, quando ele traz um perfil RGB próprio (Adobe RGB, P3…).
    cms: Option<craft_cms::Transform>,
    warnings: Vec<String>,
}

fn bounds(l: &Layer, canvas: Rect) -> Rect {
    compose::layer_bounds(l, canvas).intersect(&canvas)
}

fn hex(c: [u8; 4], cms: Option<&craft_cms::Transform>) -> String {
    let mut o = c;
    if let Some(t) = cms {
        let _ = t.convert_u8(&c, 4, &mut o, 4, true);
    }
    format!("#{:02x}{:02x}{:02x}", o[0], o[1], o[2])
}

/// Caixa do que realmente aparece na camada (sem a sobra transparente em volta da foto).
fn tight(doc: &Document, l: &Layer, b: Rect) -> Rect {
    let im = compose::render_layer_in(doc, l, b).to_rgba8();
    let (w, mut o) = (im.width as i32, [i32::MAX, i32::MAX, -1, -1]);
    for (i, p) in im.pixels.chunks_exact(4).enumerate() {
        if p[3] > 40 {
            let (x, y) = (i as i32 % w, i as i32 / w);
            o = [o[0].min(x), o[1].min(y), o[2].max(x), o[3].max(y)];
        }
    }
    if o[2] < 0 { b } else { Rect::new(b.x0 + o[0], b.y0 + o[1], b.x0 + o[2] + 1, b.y0 + o[3] + 1) }
}

fn text_json(l: &Layer, cms: Option<&craft_cms::Transform>) -> Value {
    let LayerContent::Text(t) = &l.content else { return Value::Null };
    let m = t.transform.m;
    // altura real da letra na página: tamanho × escala vertical da transformação
    let scale = (m[2] * m[2] + m[3] * m[3]).sqrt();
    let mut runs = Vec::new();
    let mut at = 0usize;
    for r in &t.runs {
        let end = (at + r.len).min(t.text.len());
        let s = t.text.get(at..end).unwrap_or("");
        at = end;
        runs.push(json!({"t": s, "size": f64::from(r.style.size_pt) * scale * f64::from(r.style.vertical_scale), "color": hex(r.style.color.to_rgba8(), cms),
            "font": r.style.font_family, "ps": r.style.postscript_name, "weight": r.style.weight, "italic": r.style.italic || r.style.faux_italic, "shift": f64::from(r.style.baseline_shift_pt) * scale, "lead": r.style.leading_pt.map(|v| f64::from(v) * scale)}));
    }
    let align = match t.paragraphs.first().map(|p| p.style.align) {
        Some(TextAlign::Center | TextAlign::JustifyCenter) => "center",
        Some(TextAlign::Right | TextAlign::JustifyRight) => "right",
        _ => "left",
    };
    json!({"t": t.text, "size": f64::from(t.size_pt) * scale, "color": hex(t.color.to_rgba8(), cms), "font": t.font_family, "align": align,
        "by": matches!(t.shape, photocraft_doc::text::TextShape::Point).then_some(m[5]), "runs": runs})
}

fn walk(me: &Psd, layers: &[Layer], path: &mut Vec<u64>, shown: bool, canvas: Rect, out: &mut Vec<Value>) {
    for l in layers {
        let vis = shown && l.visible && l.opacity > 0.0;
        let mut b = bounds(l, canvas);
        let area = |r: Rect| u64::from(r.width()) * u64::from(r.height());
        if vis && !b.is_empty() && matches!(l.content, LayerContent::Raster(_) | LayerContent::Smart(_)) && area(b) * 2 < area(canvas) {
            b = tight(&me.doc, l, b);
        }
        let full = compose::composite_bounds(l, canvas).unwrap_or(canvas);
        out.push(json!({"id": l.id.0, "path": path, "name": l.name, "kind": l.content.kind_name(), "visible": vis, "clipped": l.clipped,
            "x": b.x0, "y": b.y0, "w": b.width(), "h": b.height(),
            "fx": [full.x0, full.y0, full.width(), full.height()], "text": text_json(l, me.cms.as_ref()),
            "artboard": matches!(&l.content, LayerContent::Group(g) if g.artboard.is_some())}));
        if let LayerContent::Group(g) = &l.content {
            path.push(l.id.0);
            walk(me, &g.children, path, vis, canvas, out);
            path.pop();
        }
    }
}

fn hide(layers: &mut [Layer], ids: &HashSet<u64>) {
    for l in layers {
        if ids.contains(&l.id.0) {
            l.visible = false;
        } else if let LayerContent::Group(g) = &mut l.content {
            hide(&mut g.children, ids);
        }
    }
}

/// Deixa visíveis só as camadas pedidas (com os filhos). Devolve se sobrou algo.
fn keep(layers: &mut [Layer], ids: &HashSet<u64>) -> bool {
    let mut any = false;
    for l in layers {
        if ids.contains(&l.id.0) {
            any = true;
        } else if let LayerContent::Group(g) = &mut l.content {
            if keep(&mut g.children, ids) { any = true } else { l.visible = false }
        } else {
            l.visible = false;
        }
    }
    any
}

impl Psd {
    pub fn open(bytes: &[u8]) -> Result<Self, String> {
        let opts = photocraft_io::ImportOptions { psd_high_memory_approved: true, ..Default::default() };
        let r = photocraft_io::import_with_options("arte.psd", bytes, &opts).map_err(|e| e.to_string())?;
        let cms = (r.document.mode == photocraft_color::ColorMode::Rgb).then_some(r.document.icc_profile.as_ref()).flatten().and_then(|b| {
            use craft_cms::{Builtin, ColorSpace, Intent, Profile, Transform};
            let p = Profile::parse(b).ok().filter(|p| p.color_space == ColorSpace::Rgb)?;
            Transform::new(&p, Builtin::Srgb.profile(), Intent::RelativeColorimetric, true).ok()
        });
        Ok(Self { doc: r.document, cms, warnings: r.warnings })
    }

    pub fn info(&self) -> Value {
        let c = self.doc.bounds();
        let mut out = Vec::new();
        walk(self, &self.doc.layers, &mut Vec::new(), true, c, &mut out);
        json!({"w": c.width(), "h": c.height(), "dpi": self.doc.resolution_dpi, "mode": format!("{:?}", self.doc.mode), "warnings": self.warnings, "layers": out})
    }

    /// Desenha o retângulo em RGBA. `only` = fundo transparente só com essas camadas.
    pub fn render(&self, ids: &[u64], only: bool, r: Rect) -> Vec<u8> {
        let ids: HashSet<u64> = ids.iter().copied().collect();
        let mut doc = self.doc.clone();
        let mut layers = doc.layers.to_vec();
        if only { keep(&mut layers, &ids); } else { hide(&mut layers, &ids); }
        doc.layers = layers.into();
        let px = compose::render_tiled(&doc, r, 512).to_rgba8().pixels;
        let Some(t) = &self.cms else { return px };
        let mut o = px.clone();
        if t.convert_u8(&px, 4, &mut o, 4, true).is_ok() { o } else { px }
    }
}

// ---- ponte com o JavaScript (sem wasm-bindgen): memória crua + JSON
#[cfg(target_arch = "wasm32")]
mod ffi {
    use super::*;
    use std::cell::RefCell;
    thread_local! {
        static CUR: RefCell<Option<Psd>> = const { RefCell::new(None) };
        static OUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    }
    fn give(v: Vec<u8>) -> usize {
        OUT.with(|o| { *o.borrow_mut() = v; o.borrow().len() })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn pc_alloc(n: usize) -> *mut u8 {
        let mut v = vec![0u8; n].into_boxed_slice();
        let p = v.as_mut_ptr();
        std::mem::forget(v);
        p
    }
    /// # Safety
    /// `p` e `n` vêm de `pc_alloc`; a memória passa a ser daqui.
    unsafe fn take(p: *mut u8, n: usize) -> Vec<u8> {
        unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, n)) }.into_vec()
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn pc_out() -> *const u8 {
        OUT.with(|o| o.borrow().as_ptr())
    }
    /// # Safety
    /// ver `take`
    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn pc_open(p: *mut u8, n: usize) -> usize {
        std::panic::set_hook(Box::new(|i| { let s = format!("{{\"error\":{}}}", json!(i.to_string())); give(s.into_bytes()); }));
        CUR.with(|c| *c.borrow_mut() = None);
        let bytes = unsafe { take(p, n) };
        let v = match Psd::open(&bytes) {
            Ok(d) => { let i = d.info(); CUR.with(|c| *c.borrow_mut() = Some(d)); i }
            Err(e) => json!({"error": e}),
        };
        give(v.to_string().into_bytes())
    }
    /// `p`/`n`: JSON `{"ids":[],"only":false,"r":[x,y,w,h]}`
    /// # Safety
    /// ver `take`
    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn pc_render(p: *mut u8, n: usize) -> usize {
        let q: Value = serde_json::from_slice(&unsafe { take(p, n) }).unwrap_or(Value::Null);
        let ids: Vec<u64> = q["ids"].as_array().map(|a| a.iter().filter_map(Value::as_u64).collect()).unwrap_or_default();
        let g = |i: usize| q["r"][i].as_i64().unwrap_or(0) as i32;
        let r = Rect::new(g(0), g(1), g(0) + g(2), g(1) + g(3));
        CUR.with(|c| c.borrow().as_ref().map_or(0, |d| give(d.render(&ids, q["only"] == true, r))))
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn pc_close() {
        CUR.with(|c| *c.borrow_mut() = None);
        OUT.with(|o| *o.borrow_mut() = Vec::new());
    }
}
