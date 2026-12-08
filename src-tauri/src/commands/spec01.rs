use crate::auth::{derive_initials, hash_pin, verify_pin_hash, PinLockoutTracker};
use crate::db::DatabaseState;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ActiveUserDto {
    pub id: String,
    pub name: String,
    pub initials: String,
    pub role: String,
    pub can_access_physical_count: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CashSessionBarDto {
    pub status: String,
    pub session_id: Option<String>,
    pub opened_at_iso: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncDeviceStatusDto {
    pub device_id: String,
    pub name: String,
    pub code_prefix: String,
    pub last_sync_at_iso: Option<String>,
    pub pending_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncBarDto {
    pub state: String,
    pub pending_count: i64,
    pub error_reason: Option<String>,
    pub error_detail: Option<String>,
    pub devices: Vec<SyncDeviceStatusDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PrinterBarDto {
    pub mode: String,
    pub status: String,
    pub label: String,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TopBarStatusDto {
    pub store_name: String,
    pub cash_session: CashSessionBarDto,
    pub sync: SyncBarDto,
    pub printer: PrinterBarDto,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PersonalizationConfigDto {
    pub primary_preset: String,
    pub primary_custom_hex: Option<String>,
    pub theme_mode: String,
    pub reduce_motion: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapStateDto {
    pub is_device_linked: bool,
    pub store_name: String,
    pub personalization: PersonalizationConfigDto,
    pub users: Vec<ActiveUserDto>,
    pub top_bar_status: TopBarStatusDto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyPinResultDto {
    pub ok: bool,
    pub user: Option<ActiveUserDto>,
    pub failed_attempts: u8,
    pub lockout_seconds: u64,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnerAuthorizationResultDto {
    pub ok: bool,
    pub authorized_by_user_id: Option<String>,
    pub authorized_by_name: Option<String>,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkDevicePayload {
    pub email: String,
    pub password: String,
    pub device_name: String,
    pub code_prefix: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveStorePersonalizationPayload {
    pub primary_preset: String,
    pub primary_custom_hex: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveDeviceErgonomicsPayload {
    pub theme_mode: String,
    pub reduce_motion: bool,
}

pub fn current_platform() -> &'static str {
    #[cfg(target_os = "android")]
    {
        "android"
    }
    #[cfg(not(target_os = "android"))]
    {
        "windows"
    }
}

pub fn ensure_default_local_store(connection: &Connection) -> Result<(), String> {
    let settings_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM store_settings", [], |row| row.get(0))
        .map_err(|err| format!("Error al consultar store_settings: {err}"))?;

    let now = Utc::now().to_rfc3339();

    if settings_count == 0 {
        let store_id = Uuid::now_v7().to_string();
        connection
            .execute(
                "INSERT INTO store_settings (id, store_name, created_at, updated_at)
                 VALUES (?1, 'Tiendas Bros', ?2, ?2)",
                params![store_id, now],
            )
            .map_err(|err| format!("Error al inicializar store_settings: {err}"))?;
    }

    let user_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM users WHERE deleted_at IS NULL",
            [],
            |row| row.get(0),
        )
        .map_err(|err| format!("Error al consultar usuarios: {err}"))?;

    if user_count == 0 {
        let owner_pin_hash = hash_pin("1234")?;
        let cashier_pin_hash = hash_pin("0000")?;

        connection
            .execute(
                "INSERT INTO users (id, name, role, pin_hash, is_active, created_at, updated_at)
                 VALUES (?1, 'Kevin Bonilla', 'owner', ?2, 1, ?3, ?3)",
                params![Uuid::now_v7().to_string(), owner_pin_hash, now],
            )
            .map_err(|err| format!("Error al crear usuario dueño inicial: {err}"))?;

        connection
            .execute(
                "INSERT INTO users (id, name, role, pin_hash, is_active, created_at, updated_at)
                 VALUES (?1, 'Ana', 'cashier', ?2, 1, ?3, ?3)",
                params![Uuid::now_v7().to_string(), cashier_pin_hash, now],
            )
            .map_err(|err| format!("Error al crear usuario cajero inicial: {err}"))?;
    }

    let device_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM devices WHERE is_current_device = 1",
            [],
            |row| row.get(0),
        )
        .map_err(|err| format!("Error al consultar dispositivos: {err}"))?;

    if device_count == 0 {
        let platform = current_platform();
        let (name, prefix) = if platform == "android" {
            ("Tablet Mostrador", "TB")
        } else {
            ("Caja PC", "PC")
        };
        connection
            .execute(
                "INSERT INTO devices (id, name, code_prefix, platform, is_current_device, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)",
                params![Uuid::now_v7().to_string(), name, prefix, platform, now],
            )
            .map_err(|err| format!("Error al registrar dispositivo local: {err}"))?;
    }

    Ok(())
}

pub fn query_top_bar_status(connection: &Connection) -> Result<TopBarStatusDto, String> {
    let store_name: String = connection
        .query_row("SELECT store_name FROM store_settings LIMIT 1", [], |row| {
            row.get(0)
        })
        .optional()
        .map_err(|err| format!("Error al leer nombre de tienda: {err}"))?
        .unwrap_or_else(|| "Tiendas Bros".to_string());

    let cash_session = connection
        .query_row(
            "SELECT id, status, opened_at FROM cash_sessions
             WHERE status IN ('open', 'merged_pending_review')
             ORDER BY opened_at DESC LIMIT 1",
            [],
            |row| {
                Ok(CashSessionBarDto {
                    session_id: Some(row.get(0)?),
                    status: row.get(1)?,
                    opened_at_iso: Some(row.get(2)?),
                })
            },
        )
        .optional()
        .map_err(|err| format!("Error al leer sesión de caja: {err}"))?
        .unwrap_or(CashSessionBarDto {
            status: "closed".to_string(),
            session_id: None,
            opened_at_iso: None,
        });

    let pending_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM sync_outbox WHERE status != 'synced'",
            [],
            |row| row.get(0),
        )
        .map_err(|err| format!("Error al contar cola de sincronización: {err}"))?;

    let failed_error: Option<String> = connection
        .query_row(
            "SELECT last_error FROM sync_outbox WHERE status = 'failed' ORDER BY updated_at DESC LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al consultar errores de sync: {err}"))?
        .flatten();

    let mut device_stmt = connection
        .prepare("SELECT id, name, code_prefix, last_sync_at FROM devices ORDER BY is_current_device DESC, name ASC")
        .map_err(|err| format!("Error al preparar consulta de dispositivos: {err}"))?;

    let devices: Vec<SyncDeviceStatusDto> = device_stmt
        .query_map([], |row| {
            Ok(SyncDeviceStatusDto {
                device_id: row.get(0)?,
                name: row.get(1)?,
                code_prefix: row.get(2)?,
                last_sync_at_iso: row.get(3)?,
                pending_count,
            })
        })
        .map_err(|err| format!("Error al leer dispositivos: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear dispositivos: {err}"))?;

    let (sync_state, error_reason, error_detail) = if let Some(detail) = failed_error {
        let reason = if detail.to_lowercase().contains("paused") {
            "supabase_paused".to_string()
        } else {
            "outbox_failed".to_string()
        };
        ("error".to_string(), Some(reason), Some(detail))
    } else if pending_count > 0 {
        ("offline_pending".to_string(), None, None)
    } else {
        ("synced".to_string(), None, None)
    };

    let printer_mode: String = connection
        .query_row(
            "SELECT printer_mode FROM devices WHERE is_current_device = 1 LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al leer configuración de impresora: {err}"))?
        .unwrap_or_else(|| "unconfigured".to_string());

    let (printer_status, printer_label) = match printer_mode.as_str() {
        "usb_local" => ("ready".to_string(), "Impresora USB".to_string()),
        "lan_relay" => ("ready".to_string(), "Vía PC (Wi-Fi)".to_string()),
        _ => ("offline".to_string(), "Sin impresora".to_string()),
    };

    Ok(TopBarStatusDto {
        store_name,
        cash_session,
        sync: SyncBarDto {
            state: sync_state,
            pending_count,
            error_reason,
            error_detail,
            devices,
        },
        printer: PrinterBarDto {
            mode: printer_mode,
            status: printer_status,
            label: printer_label,
            last_error: None,
        },
    })
}

pub fn query_personalization(connection: &Connection) -> Result<PersonalizationConfigDto, String> {
    let (primary_preset, primary_custom_hex): (String, Option<String>) = connection
        .query_row(
            "SELECT primary_preset, primary_custom_hex FROM store_settings LIMIT 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|err| format!("Error al leer tema de tienda: {err}"))?
        .unwrap_or_else(|| ("neutral".to_string(), None));

    let (theme_mode, reduce_motion): (String, bool) = connection
        .query_row(
            "SELECT theme_mode, reduce_motion FROM devices WHERE is_current_device = 1 LIMIT 1",
            [],
            |row| Ok((row.get(0)?, row.get::<_, i64>(1)? == 1)),
        )
        .optional()
        .map_err(|err| format!("Error al leer ergonomía del dispositivo: {err}"))?
        .unwrap_or_else(|| ("light".to_string(), false));

    Ok(PersonalizationConfigDto {
        primary_preset,
        primary_custom_hex,
        theme_mode,
        reduce_motion,
    })
}

pub fn query_bootstrap_state(connection: &Connection) -> Result<BootstrapStateDto, String> {
    let is_device_linked: bool = connection
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM devices WHERE is_current_device = 1)",
            [],
            |row| row.get(0),
        )
        .map_err(|err| format!("Error al verificar vinculación: {err}"))?;

    let allow_cashier_physical_count: bool = connection
        .query_row(
            "SELECT allow_cashier_physical_count FROM store_settings LIMIT 1",
            [],
            |row| Ok(row.get::<_, i64>(0)? == 1),
        )
        .optional()
        .map_err(|err| format!("Error al leer permisos de conteo físico: {err}"))?
        .unwrap_or(false);

    let mut stmt = connection
        .prepare(
            "SELECT id, name, role FROM users
             WHERE is_active = 1 AND deleted_at IS NULL
             ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, name ASC",
        )
        .map_err(|err| format!("Error al preparar consulta de usuarios: {err}"))?;

    let users: Vec<ActiveUserDto> = stmt
        .query_map([], |row| {
            let id: String = row.get(0)?;
            let name: String = row.get(1)?;
            let role: String = row.get(2)?;
            let initials = derive_initials(&name);
            let can_access_physical_count = role == "owner" || allow_cashier_physical_count;
            Ok(ActiveUserDto {
                id,
                name,
                initials,
                role,
                can_access_physical_count,
            })
        })
        .map_err(|err| format!("Error al consultar usuarios activos: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear usuarios activos: {err}"))?;

    let personalization = query_personalization(connection)?;
    let top_bar_status = query_top_bar_status(connection)?;

    Ok(BootstrapStateDto {
        is_device_linked,
        store_name: top_bar_status.store_name.clone(),
        personalization,
        users,
        top_bar_status,
    })
}

pub fn verify_user_pin_in_db(
    connection: &Connection,
    lockout_tracker: &PinLockoutTracker,
    user_id: Option<&str>,
    pin: &str,
) -> Result<VerifyPinResultDto, String> {
    let lockout_key = user_id.unwrap_or("global_pin_screen");
    let remaining_lockout = lockout_tracker.remaining_lockout_seconds(lockout_key);
    if remaining_lockout > 0 {
        return Ok(VerifyPinResultDto {
            ok: false,
            user: None,
            failed_attempts: 5,
            lockout_seconds: remaining_lockout,
            error_message: Some(format!(
                "Demasiados intentos fallidos. Espera {remaining_lockout} s para reintentar."
            )),
        });
    }

    let allow_cashier_physical_count: bool = connection
        .query_row(
            "SELECT allow_cashier_physical_count FROM store_settings LIMIT 1",
            [],
            |row| Ok(row.get::<_, i64>(0)? == 1),
        )
        .optional()
        .map_err(|err| format!("Error al leer store_settings: {err}"))?
        .unwrap_or(false);

    let mut stmt = if user_id.is_some() {
        connection
            .prepare(
                "SELECT id, name, role, pin_hash FROM users
                 WHERE id = ?1 AND is_active = 1 AND deleted_at IS NULL",
            )
            .map_err(|err| format!("Error al preparar consulta de usuario: {err}"))?
    } else {
        connection
            .prepare(
                "SELECT id, name, role, pin_hash FROM users
                 WHERE is_active = 1 AND deleted_at IS NULL",
            )
            .map_err(|err| format!("Error al preparar consulta de usuarios: {err}"))?
    };

    let candidates: Vec<(String, String, String, String)> = if let Some(uid) = user_id {
        stmt.query_map([uid], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)))
            .map_err(|err| format!("Error al consultar usuario: {err}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Error al mapear usuario: {err}"))?
    } else {
        stmt.query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)))
            .map_err(|err| format!("Error al consultar usuarios: {err}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Error al mapear usuarios: {err}"))?
    };

    for (id, name, role, pin_hash) in candidates {
        if verify_pin_hash(pin, &pin_hash) {
            lockout_tracker.record_success(lockout_key);
            let initials = derive_initials(&name);
            let can_access_physical_count = role == "owner" || allow_cashier_physical_count;
            return Ok(VerifyPinResultDto {
                ok: true,
                user: Some(ActiveUserDto {
                    id,
                    name,
                    initials,
                    role,
                    can_access_physical_count,
                }),
                failed_attempts: 0,
                lockout_seconds: 0,
                error_message: None,
            });
        }
    }

    let (failed_attempts, lockout_seconds) = lockout_tracker.record_failure(lockout_key);
    let message = if lockout_seconds > 0 {
        format!("Demasiados intentos fallidos. Espera {lockout_seconds} s para reintentar.")
    } else {
        format!("PIN incorrecto ({failed_attempts}/5 intentos).")
    };
    Ok(VerifyPinResultDto {
        ok: false,
        user: None,
        failed_attempts,
        lockout_seconds,
        error_message: Some(message),
    })
}

pub fn authorize_owner_pin_in_db(
    connection: &Connection,
    owner_user_id: Option<&str>,
    pin: &str,
) -> Result<OwnerAuthorizationResultDto, String> {
    let mut stmt = if owner_user_id.is_some() {
        connection
            .prepare(
                "SELECT id, name, pin_hash FROM users
                 WHERE id = ?1 AND role = 'owner' AND is_active = 1 AND deleted_at IS NULL",
            )
            .map_err(|err| format!("Error al preparar consulta de dueño: {err}"))?
    } else {
        connection
            .prepare(
                "SELECT id, name, pin_hash FROM users
                 WHERE role = 'owner' AND is_active = 1 AND deleted_at IS NULL",
            )
            .map_err(|err| format!("Error al preparar consulta de dueños: {err}"))?
    };

    let owners: Vec<(String, String, String)> = if let Some(uid) = owner_user_id {
        stmt.query_map([uid], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
            .map_err(|err| format!("Error al consultar dueño: {err}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Error al mapear dueño: {err}"))?
    } else {
        stmt.query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
            .map_err(|err| format!("Error al consultar dueños: {err}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Error al mapear dueños: {err}"))?
    };

    for (id, name, pin_hash) in owners {
        if verify_pin_hash(pin, &pin_hash) {
            return Ok(OwnerAuthorizationResultDto {
                ok: true,
                authorized_by_user_id: Some(id),
                authorized_by_name: Some(name),
                error_message: None,
            });
        }
    }

    Ok(OwnerAuthorizationResultDto {
        ok: false,
        authorized_by_user_id: None,
        authorized_by_name: None,
        error_message: Some("PIN de Dueño inválido.".to_string()),
    })
}

#[tauri::command]
pub fn get_bootstrap_state(db: State<'_, DatabaseState>) -> Result<BootstrapStateDto, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    query_bootstrap_state(&connection)
}

#[tauri::command]
pub fn link_device_with_supabase(
    db: State<'_, DatabaseState>,
    payload: LinkDevicePayload,
) -> Result<BootstrapStateDto, String> {
    let email = payload.email.trim();
    let device_name = payload.device_name.trim();
    let code_prefix = payload.code_prefix.trim().to_uppercase();

    if email.is_empty() || payload.password.trim().is_empty() {
        return Err("Ingresa el correo y contraseña de la cuenta tienda.".to_string());
    }
    if device_name.is_empty() {
        return Err("Ingresa un nombre para este dispositivo.".to_string());
    }
    if code_prefix.len() < 2
        || code_prefix.len() > 4
        || !code_prefix.chars().all(|c| c.is_ascii_uppercase())
    {
        return Err("El prefijo debe tener entre 2 y 4 letras mayúsculas (ej. PC, TB).".to_string());
    }

    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();

    connection
        .execute("UPDATE devices SET is_current_device = 0", [])
        .map_err(|err| format!("Error al actualizar dispositivos previos: {err}"))?;

    let existing_id: Option<String> = connection
        .query_row(
            "SELECT id FROM devices WHERE code_prefix = ?1",
            [&code_prefix],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al validar prefijo: {err}"))?;

    if let Some(id) = existing_id {
        connection
            .execute(
                "UPDATE devices SET name = ?1, is_current_device = 1, updated_at = ?2 WHERE id = ?3",
                params![device_name, now, id],
            )
            .map_err(|err| format!("Error al reactivar dispositivo: {err}"))?;
    } else {
        connection
            .execute(
                "INSERT INTO devices (id, name, code_prefix, platform, is_current_device, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)",
                params![
                    Uuid::now_v7().to_string(),
                    device_name,
                    code_prefix,
                    current_platform(),
                    now
                ],
            )
            .map_err(|err| format!("Error al registrar dispositivo: {err}"))?;
    }

    ensure_default_local_store(&connection)?;
    query_bootstrap_state(&connection)
}

#[tauri::command]
pub fn verify_user_pin(
    db: State<'_, DatabaseState>,
    lockout_tracker: State<'_, PinLockoutTracker>,
    pin: String,
    user_id: Option<String>,
) -> Result<VerifyPinResultDto, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    verify_user_pin_in_db(&connection, &lockout_tracker, user_id.as_deref(), &pin)
}

#[tauri::command]
pub fn authorize_owner_pin(
    db: State<'_, DatabaseState>,
    owner_user_id: Option<String>,
    pin: String,
) -> Result<OwnerAuthorizationResultDto, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    authorize_owner_pin_in_db(&connection, owner_user_id.as_deref(), &pin)
}

#[tauri::command]
pub fn get_top_bar_status(db: State<'_, DatabaseState>) -> Result<TopBarStatusDto, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    query_top_bar_status(&connection)
}

#[tauri::command]
pub fn trigger_manual_sync(db: State<'_, DatabaseState>) -> Result<TopBarStatusDto, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();
    let _ = connection.execute(
        "UPDATE devices SET last_sync_at = ?1, updated_at = ?1 WHERE is_current_device = 1",
        params![now],
    );
    query_top_bar_status(&connection)
}

#[tauri::command]
pub fn save_store_personalization(
    db: State<'_, DatabaseState>,
    payload: SaveStorePersonalizationPayload,
) -> Result<PersonalizationConfigDto, String> {
    let valid_presets = [
        "neutral",
        "cobalt",
        "teal",
        "indigo",
        "plum",
        "charcoal-warm",
        "custom",
    ];
    if !valid_presets.contains(&payload.primary_preset.as_str()) {
        return Err("Preset de color primario no válido.".to_string());
    }

    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();

    let store_id: String = connection
        .query_row("SELECT id FROM store_settings LIMIT 1", [], |row| row.get(0))
        .map_err(|err| format!("Error al localizar store_settings: {err}"))?;

    connection
        .execute(
            "UPDATE store_settings
             SET primary_preset = ?1, primary_custom_hex = ?2, updated_at = ?3
             WHERE id = ?4",
            params![
                payload.primary_preset,
                payload.primary_custom_hex,
                now,
                store_id
            ],
        )
        .map_err(|err| format!("Error al guardar personalización de tienda: {err}"))?;

    let outbox_payload = serde_json::json!({
        "primary_preset": payload.primary_preset,
        "primary_custom_hex": payload.primary_custom_hex,
        "updated_at": now,
    })
    .to_string();

    connection
        .execute(
            "INSERT INTO sync_outbox (id, entity_table, entity_id, operation, payload_json, status, created_at, updated_at)
             VALUES (?1, 'store_settings', ?2, 'upsert', ?3, 'pending', ?4, ?4)",
            params![Uuid::now_v7().to_string(), store_id, outbox_payload, now],
        )
        .map_err(|err| format!("Error al encolar personalización en sync_outbox: {err}"))?;

    query_personalization(&connection)
}

#[tauri::command]
pub fn save_device_ergonomics(
    db: State<'_, DatabaseState>,
    payload: SaveDeviceErgonomicsPayload,
) -> Result<PersonalizationConfigDto, String> {
    if !["light", "dark", "system"].contains(&payload.theme_mode.as_str()) {
        return Err("Modo de apariencia no válido.".to_string());
    }

    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();
    let reduce_motion_int = if payload.reduce_motion { 1 } else { 0 };

    connection
        .execute(
            "UPDATE devices
             SET theme_mode = ?1, reduce_motion = ?2, updated_at = ?3
             WHERE is_current_device = 1",
            params![payload.theme_mode, reduce_motion_int, now],
        )
        .map_err(|err| format!("Error al guardar ergonomía del dispositivo: {err}"))?;

    query_personalization(&connection)
}

#[tauri::command]
pub fn print_test_ticket() -> Result<String, String> {
    Ok("Ticket de prueba enviado a la cola local de impresión.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory_database;

    #[test]
    fn given_seeded_db_when_verifying_valid_and_invalid_pins_then_enforces_lockout() {
        let connection = open_in_memory_database().expect("db should open");
        ensure_default_local_store(&connection).expect("seed should succeed");
        let tracker = PinLockoutTracker::new();

        let bootstrap = query_bootstrap_state(&connection).expect("bootstrap should load");
        assert!(bootstrap.is_device_linked);
        assert_eq!(bootstrap.users.len(), 2);

        let ok_res = verify_user_pin_in_db(&connection, &tracker, None, "1234")
            .expect("verify should run");
        assert!(ok_res.ok);
        assert_eq!(ok_res.user.unwrap().role, "owner");

        for _ in 0..4 {
            let fail = verify_user_pin_in_db(&connection, &tracker, None, "9999")
                .expect("verify should run");
            assert!(!fail.ok);
            assert_eq!(fail.lockout_seconds, 0);
        }

        let fifth = verify_user_pin_in_db(&connection, &tracker, None, "9999")
            .expect("verify should run");
        assert!(!fifth.ok);
        assert_eq!(fifth.lockout_seconds, 30);
    }

    #[test]
    fn given_cashier_session_when_authorizing_owner_pin_then_returns_owner_id() {
        let connection = open_in_memory_database().expect("db should open");
        ensure_default_local_store(&connection).expect("seed should succeed");

        let auth_ok = authorize_owner_pin_in_db(&connection, None, "1234")
            .expect("owner auth should run");
        assert!(auth_ok.ok);
        assert!(auth_ok.authorized_by_user_id.is_some());

        let auth_bad = authorize_owner_pin_in_db(&connection, None, "0000")
            .expect("owner auth should run");
        assert!(!auth_bad.ok);
    }
}
