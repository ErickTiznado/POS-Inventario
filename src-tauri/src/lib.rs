pub mod db;
pub mod domain;

#[tauri::command]
fn get_runtime_platform() -> &'static str {
    #[cfg(target_os = "android")]
    {
        "android"
    }
    #[cfg(not(target_os = "android"))]
    {
        "windows"
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![get_runtime_platform])
        .run(tauri::generate_context!())
        .expect("error while running Tiendas Bros POS");
}
