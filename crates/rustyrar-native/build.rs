fn main() {
    #[cfg(windows)]
    {
        println!("cargo:rerun-if-changed=icon.rc");
        println!("cargo:rerun-if-changed=../../desktop/src-tauri/icons/icon.ico");
        embed_resource::compile("icon.rc", embed_resource::NONE)
            .manifest_required()
            .expect("failed to embed the RustyRAR application icon");
    }
}
