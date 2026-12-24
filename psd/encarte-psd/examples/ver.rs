fn main() {
    let a: Vec<String> = std::env::args().collect();
    let t = std::time::Instant::now();
    let d = encarte_psd::Psd::open(&std::fs::read(&a[1]).unwrap()).unwrap();
    eprintln!("open {:?}", t.elapsed());
    println!("{}", d.info());
}
