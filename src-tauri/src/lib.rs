pub mod auth;
pub mod commands;
pub mod db;
pub mod domain;

use auth::PinLockoutTracker;
use commands::spec01::{
    authorize_owner_pin, ensure_default_local_store, get_bootstrap_state, get_top_bar_status,
    link_device_with_supabase, print_test_ticket, save_device_ergonomics,
    save_store_personalization, trigger_manual_sync, verify_user_pin,
};
use db::{open_wal_database, DatabaseState};
use tauri::Manager;

#[tauri::command]
fn get_runtime_platform() -> &'static str {
    commands::spec01::current_platform()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data directory");
            let db_path = app_data_dir.join("tiendas_bros_pos.db");
            let connection =
                open_wal_database(&db_path).expect("failed to initialize local SQLite database");
            ensure_default_local_store(&connection)
                .expect("failed to seed initial local store settings");

            app.manage(DatabaseState::from_connection(connection));
            app.manage(PinLockoutTracker::new());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_runtime_platform,
            get_bootstrap_state,
            link_device_with_supabase,
            verify_user_pin,
            authorize_owner_pin,
            get_top_bar_status,
            trigger_manual_sync,
            save_store_personalization,
            save_device_ergonomics,
            print_test_ticket
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tiendas Bros POS");
}
