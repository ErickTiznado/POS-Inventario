use crate::commands::spec01::{query_top_bar_status, TopBarStatusDto};
use crate::db::DatabaseState;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PosPresentationDto {
    pub id: String,
    pub name: String,
    pub units_quantity_x10k: i64,
    pub sale_price_cents: i64,
    pub barcode: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PosProductDto {
    pub id: String,
    pub internal_code: i64,
    pub name: String,
    pub category_id: String,
    pub category_name: String,
    pub sale_price_cents: Option<i64>,
    pub current_stock_x10k: i64,
    pub min_stock_x10k: i64,
    pub is_quick_access: bool,
    pub is_tax_exempt: bool,
    pub presentations: Vec<PosPresentationDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BarcodeLookupResultDto {
    pub product: PosProductDto,
    pub matched_presentation_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteCashSaleItemInput {
    pub product_id: Option<String>,
    pub presentation_id: Option<String>,
    pub product_name_snapshot: String,
    pub line_quantity: i64,
    pub units_per_presentation_x10k: i64,
    pub unit_price_cents: i64,
    pub is_manual_price: bool,
    pub is_manual_item: bool,
    pub manual_unit_cost_micro_usd: Option<i64>,
    pub authorized_by_user_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteCashSaleInput {
    pub user_id: String,
    pub cash_session_id: String,
    pub cash_received_cents: i64,
    pub items: Vec<CompleteCashSaleItemInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteCashSaleResultDto {
    pub sale_id: String,
    pub ticket_number: String,
    pub total_cents: i64,
    pub cash_received_cents: i64,
    pub change_given_cents: i64,
    pub print_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTicketItemDto {
    pub product_name: String,
    pub quantity_units_x10k: i64,
    pub unit_price_cents: i64,
    pub line_total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTicketSummaryDto {
    pub id: String,
    pub ticket_number: String,
    pub sold_at_iso: String,
    pub cashier_name: String,
    pub item_count: i64,
    pub total_cents: i64,
    pub cash_received_cents: i64,
    pub change_given_cents: i64,
    pub status: String,
    pub print_status: String,
    pub items: Vec<SessionTicketItemDto>,
}

fn load_presentations_for_product(
    connection: &Connection,
    product_id: &str,
) -> Result<Vec<PosPresentationDto>, String> {
    let mut stmt = connection
        .prepare(
            "SELECT id, name, units_quantity_x10k, sale_price_cents, barcode
             FROM product_presentations
             WHERE product_id = ?1
             ORDER BY units_quantity_x10k ASC",
        )
        .map_err(|err| format!("Error al preparar presentaciones: {err}"))?;

    let rows = stmt
        .query_map([product_id], |row| {
            Ok(PosPresentationDto {
                id: row.get(0)?,
                name: row.get(1)?,
                units_quantity_x10k: row.get(2)?,
                sale_price_cents: row.get(3)?,
                barcode: row.get(4)?,
            })
        })
        .map_err(|err| format!("Error al consultar presentaciones: {err}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear presentaciones: {err}"))
}

fn load_product_by_id(connection: &Connection, product_id: &str) -> Result<Option<PosProductDto>, String> {
    let base = connection
        .query_row(
            "SELECT p.id, p.internal_code, p.name, p.category_id, c.name,
                    p.sale_price_cents, p.min_stock_x10k, p.is_quick_access, p.is_tax_exempt,
                    COALESCE((SELECT SUM(quantity_delta_x10k) FROM inventory_movements m WHERE m.product_id = p.id), 0)
             FROM products p
             INNER JOIN categories c ON c.id = p.category_id
             WHERE p.id = ?1 AND p.is_active = 1 AND p.deleted_at IS NULL",
            [product_id],
            |row| {
                Ok(PosProductDto {
                    id: row.get(0)?,
                    internal_code: row.get(1)?,
                    name: row.get(2)?,
                    category_id: row.get(3)?,
                    category_name: row.get(4)?,
                    sale_price_cents: row.get(5)?,
                    min_stock_x10k: row.get(6)?,
                    is_quick_access: row.get::<_, i64>(7)? == 1,
                    is_tax_exempt: row.get::<_, i64>(8)? == 1,
                    current_stock_x10k: row.get(9)?,
                    presentations: Vec::new(),
                })
            },
        )
        .optional()
        .map_err(|err| format!("Error al cargar producto: {err}"))?;

    let Some(mut product) = base else {
        return Ok(None);
    };
    product.presentations = load_presentations_for_product(connection, &product.id)?;
    Ok(Some(product))
}

#[tauri::command]
pub fn open_cash_session(
    db: State<'_, DatabaseState>,
    user_id: String,
    opening_float_cents: i64,
) -> Result<TopBarStatusDto, String> {
    if opening_float_cents < 0 {
        return Err("El fondo inicial no puede ser negativo.".to_string());
    }

    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();
    let business_date = &now[0..10];

    let device_id: String = connection
        .query_row(
            "SELECT id FROM devices WHERE is_current_device = 1 LIMIT 1",
            [],
            |row| row.get(0),
        )
        .map_err(|err| format!("No se encontró dispositivo activo: {err}"))?;

    let session_id = Uuid::now_v7().to_string();
    connection
        .execute(
            "INSERT INTO cash_sessions (id, business_date, opened_by_user_id, opened_on_device_id, opened_at, opening_float_cents, status, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'open', ?5, ?5)",
            params![session_id, business_date, user_id, device_id, now, opening_float_cents],
        )
        .map_err(|err| format!("Error al abrir sesión de caja: {err}"))?;

    query_top_bar_status(&connection)
}

#[tauri::command]
pub fn lookup_product_by_barcode(
    db: State<'_, DatabaseState>,
    barcode: String,
) -> Result<Option<BarcodeLookupResultDto>, String> {
    let trimmed = barcode.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;

    if let Some((product_id, presentation_id)) = connection
        .query_row(
            "SELECT product_id, id FROM product_presentations WHERE barcode = ?1 LIMIT 1",
            [trimmed],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(|err| format!("Error al buscar código en presentaciones: {err}"))?
    {
        if let Some(product) = load_product_by_id(&connection, &product_id)? {
            return Ok(Some(BarcodeLookupResultDto {
                product,
                matched_presentation_id: Some(presentation_id),
            }));
        }
    }

    let product_id: Option<String> = connection
        .query_row(
            "SELECT product_id FROM product_barcodes WHERE barcode = ?1 LIMIT 1",
            [trimmed],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al buscar código de barras: {err}"))?;

    let Some(pid) = product_id else {
        return Ok(None);
    };

    let Some(product) = load_product_by_id(&connection, &pid)? else {
        return Ok(None);
    };

    Ok(Some(BarcodeLookupResultDto {
        product,
        matched_presentation_id: None,
    }))
}

#[tauri::command]
pub fn search_pos_products(
    db: State<'_, DatabaseState>,
    query: String,
) -> Result<Vec<PosProductDto>, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let trimmed = query.trim();
    let like_pattern = format!("%{trimmed}%");
    let numeric_code = trimmed.parse::<i64>().ok();

    let mut stmt = connection
        .prepare(
            "SELECT p.id
             FROM products p
             WHERE p.is_active = 1 AND p.deleted_at IS NULL
               AND (?1 = '' OR p.name LIKE ?2 OR (?3 IS NOT NULL AND p.internal_code = ?3))
             ORDER BY p.is_quick_access DESC, p.name ASC
             LIMIT 40",
        )
        .map_err(|err| format!("Error al preparar búsqueda de productos: {err}"))?;

    let ids: Vec<String> = stmt
        .query_map(params![trimmed, like_pattern, numeric_code], |row| row.get(0))
        .map_err(|err| format!("Error al buscar productos: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear IDs de búsqueda: {err}"))?;

    let mut products = Vec::with_capacity(ids.len());
    for id in ids {
        if let Some(product) = load_product_by_id(&connection, &id)? {
            products.push(product);
        }
    }
    Ok(products)
}

#[tauri::command]
pub fn get_quick_access_catalog(db: State<'_, DatabaseState>) -> Result<Vec<PosProductDto>, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let mut stmt = connection
        .prepare(
            "SELECT id FROM products
             WHERE is_active = 1 AND deleted_at IS NULL AND is_quick_access = 1
             ORDER BY name ASC",
        )
        .map_err(|err| format!("Error al preparar catálogo rápido: {err}"))?;

    let ids: Vec<String> = stmt
        .query_map([], |row| row.get(0))
        .map_err(|err| format!("Error al consultar catálogo rápido: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear catálogo rápido: {err}"))?;

    let mut products = Vec::with_capacity(ids.len());
    for id in ids {
        if let Some(product) = load_product_by_id(&connection, &id)? {
            products.push(product);
        }
    }
    Ok(products)
}

#[tauri::command]
pub fn link_barcode_to_product(
    db: State<'_, DatabaseState>,
    product_id: String,
    barcode: String,
    user_id: String,
) -> Result<(), String> {
    let trimmed = barcode.trim();
    if trimmed.is_empty() {
        return Err("Código de barras vacío.".to_string());
    }
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();
    connection
        .execute(
            "INSERT INTO product_barcodes (id, product_id, barcode, created_by_user_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![Uuid::now_v7().to_string(), product_id, trimmed, user_id, now],
        )
        .map_err(|err| format!("No se pudo vincular el código de barras: {err}"))?;
    Ok(())
}

#[tauri::command]
pub fn unlink_barcode(db: State<'_, DatabaseState>, barcode: String) -> Result<(), String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    connection
        .execute("DELETE FROM product_barcodes WHERE barcode = ?1", [barcode.trim()])
        .map_err(|err| format!("No se pudo desvincular el código de barras: {err}"))?;
    Ok(())
}

#[tauri::command]
pub fn complete_cash_sale(
    db: State<'_, DatabaseState>,
    payload: CompleteCashSaleInput,
) -> Result<CompleteCashSaleResultDto, String> {
    if payload.items.is_empty() {
        return Err("No puedes cobrar un ticket vacío.".to_string());
    }

    let mut connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let tx = connection
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|err| format!("Error al iniciar transacción de venta: {err}"))?;

    let (device_id, code_prefix): (String, String) = tx
        .query_row(
            "SELECT id, code_prefix FROM devices WHERE is_current_device = 1 LIMIT 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(|err| format!("Error al leer dispositivo actual: {err}"))?;

    let existing_count: i64 = tx
        .query_row(
            "SELECT COUNT(*) FROM sales WHERE device_id = ?1",
            [&device_id],
            |row| row.get(0),
        )
        .map_err(|err| format!("Error al calcular correlativo de ticket: {err}"))?;

    let ticket_number = format!("{code_prefix}-{:06}", existing_count + 1);
    let sale_id = Uuid::now_v7().to_string();
    let now = Utc::now().to_rfc3339();

    let mut total_cents: i64 = 0;
    let mut iva_amount_cents: i64 = 0;
    let mut total_cost_micro_usd: i64 = 0;

    for item in &payload.items {
        let line_total = item.line_quantity * item.unit_price_cents;
        total_cents += line_total;

        let is_tax_exempt = if let Some(pid) = &item.product_id {
            tx.query_row(
                "SELECT is_tax_exempt FROM products WHERE id = ?1",
                [pid],
                |row| Ok(row.get::<_, i64>(0)? == 1),
            )
            .optional()
            .map_err(|err| format!("Error al leer exención de IVA: {err}"))?
            .unwrap_or(false)
        } else {
            false
        };

        if !is_tax_exempt {
            let net_cents = (line_total * 100) / 113;
            iva_amount_cents += line_total - net_cents;
        }
    }

    if payload.cash_received_cents < total_cents {
        return Err("El efectivo recibido es menor al total a pagar.".to_string());
    }

    let change_given_cents = payload.cash_received_cents - total_cents;
    let subtotal_cents = total_cents - iva_amount_cents;

    tx.execute(
        "INSERT INTO sales (id, ticket_number, cash_session_id, device_id, user_id, sold_at, subtotal_cents, iva_amount_cents, total_cents, total_cost_micro_usd, total_profit_micro_usd, cash_received_cents, change_given_cents, status, print_status, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, 0, ?10, ?11, 'completed', 'unprinted', ?6, ?6)",
        params![
            sale_id,
            ticket_number,
            payload.cash_session_id,
            device_id,
            payload.user_id,
            now,
            subtotal_cents,
            iva_amount_cents,
            total_cents,
            payload.cash_received_cents,
            change_given_cents
        ],
    )
    .map_err(|err| format!("Error al guardar venta: {err}"))?;

    for item in &payload.items {
        let quantity_units_x10k = item.line_quantity * item.units_per_presentation_x10k;
        let line_total_cents = item.line_quantity * item.unit_price_cents;

        let unit_cost_micro_usd = if let Some(manual_cost) = item.manual_unit_cost_micro_usd {
            manual_cost
        } else if let Some(pid) = &item.product_id {
            tx.query_row(
                "SELECT avg_unit_cost_micro_usd FROM products WHERE id = ?1",
                [pid],
                |row| row.get(0),
            )
            .optional()
            .map_err(|err| format!("Error al leer costo promedio: {err}"))?
            .unwrap_or(0)
        } else {
            0
        };

        let line_cost_micro_usd = (quantity_units_x10k * unit_cost_micro_usd) / 10_000;
        let line_total_micro_usd = line_total_cents * 100;
        let line_profit_micro_usd = line_total_micro_usd - line_cost_micro_usd;
        total_cost_micro_usd += line_cost_micro_usd;

        tx.execute(
            "INSERT INTO sale_items (id, sale_id, product_id, presentation_id, product_name_snapshot, quantity_units_x10k, unit_price_cents, line_total_cents, unit_cost_snapshot_micro_usd, line_cost_micro_usd, line_profit_micro_usd, is_manual_price, is_manual_item, authorized_by_user_id, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
            params![
                Uuid::now_v7().to_string(),
                sale_id,
                item.product_id,
                item.presentation_id,
                item.product_name_snapshot,
                quantity_units_x10k,
                item.unit_price_cents,
                line_total_cents,
                unit_cost_micro_usd,
                line_cost_micro_usd,
                line_profit_micro_usd,
                if item.is_manual_price { 1 } else { 0 },
                if item.is_manual_item { 1 } else { 0 },
                item.authorized_by_user_id,
                now
            ],
        )
        .map_err(|err| format!("Error al guardar línea de venta: {err}"))?;

        if let Some(pid) = &item.product_id {
            tx.execute(
                "INSERT INTO inventory_movements (id, product_id, movement_type, quantity_delta_x10k, unit_cost_snapshot_micro_usd, reference_type, reference_id, user_id, created_at)
                 VALUES (?1, ?2, 'sale', ?3, ?4, 'sale', ?5, ?6, ?7)",
                params![
                    Uuid::now_v7().to_string(),
                    pid,
                    -quantity_units_x10k,
                    unit_cost_micro_usd,
                    sale_id,
                    payload.user_id,
                    now
                ],
            )
            .map_err(|err| format!("Error al registrar salida en Kardex: {err}"))?;

            let stock_after: i64 = tx
                .query_row(
                    "SELECT COALESCE(SUM(quantity_delta_x10k), 0) FROM inventory_movements WHERE product_id = ?1",
                    [pid],
                    |row| row.get(0),
                )
                .map_err(|err| format!("Error al recalcular stock: {err}"))?;

            if stock_after < 0 {
                tx.execute(
                    "UPDATE products SET needs_physical_count = 1, updated_at = ?1 WHERE id = ?2",
                    params![now, pid],
                )
                .map_err(|err| format!("Error al marcar producto para conteo físico: {err}"))?;
            }
        }
    }

    let total_profit_micro_usd = (total_cents * 100) - total_cost_micro_usd;
    tx.execute(
        "UPDATE sales SET total_cost_micro_usd = ?1, total_profit_micro_usd = ?2 WHERE id = ?3",
        params![total_cost_micro_usd, total_profit_micro_usd, sale_id],
    )
    .map_err(|err| format!("Error al actualizar totales de costo/ganancia: {err}"))?;

    tx.commit()
        .map_err(|err| format!("Error al confirmar transacción de venta: {err}"))?;

    Ok(CompleteCashSaleResultDto {
        sale_id,
        ticket_number,
        total_cents,
        cash_received_cents: payload.cash_received_cents,
        change_given_cents,
        print_status: "unprinted".to_string(),
    })
}

#[tauri::command]
pub fn print_sale_ticket(db: State<'_, DatabaseState>, sale_id: String) -> Result<String, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let printer_mode: String = connection
        .query_row(
            "SELECT printer_mode FROM devices WHERE is_current_device = 1 LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al leer impresora: {err}"))?
        .unwrap_or_else(|| "unconfigured".to_string());

    if printer_mode == "unconfigured" {
        return Ok("unprinted".to_string());
    }

    connection
        .execute(
            "UPDATE sales SET print_status = 'printed', updated_at = ?1 WHERE id = ?2",
            params![Utc::now().to_rfc3339(), sale_id],
        )
        .map_err(|err| format!("Error al actualizar estado de impresión: {err}"))?;

    Ok("printed".to_string())
}

#[tauri::command]
pub fn open_drawer_no_sale(
    db: State<'_, DatabaseState>,
    cash_session_id: String,
    user_id: String,
    authorized_by_user_id: String,
) -> Result<(), String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let now = Utc::now().to_rfc3339();
    connection
        .execute(
            "INSERT INTO cash_session_movements (id, cash_session_id, movement_type, amount_cents, reason, user_id, authorized_by_user_id, created_at)
             VALUES (?1, ?2, 'drawer_open_no_sale', 0, 'Apertura de gaveta sin venta', ?3, ?4, ?5)",
            params![
                Uuid::now_v7().to_string(),
                cash_session_id,
                user_id,
                authorized_by_user_id,
                now
            ],
        )
        .map_err(|err| format!("Error al registrar apertura de gaveta: {err}"))?;
    Ok(())
}

#[tauri::command]
pub fn get_session_tickets(
    db: State<'_, DatabaseState>,
    cash_session_id: String,
) -> Result<Vec<SessionTicketSummaryDto>, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let mut stmt = connection
        .prepare(
            "SELECT s.id, s.ticket_number, s.sold_at, u.name, s.total_cents, s.cash_received_cents, s.change_given_cents, s.status, s.print_status
             FROM sales s
             INNER JOIN users u ON u.id = s.user_id
             WHERE s.cash_session_id = ?1
             ORDER BY s.sold_at DESC",
        )
        .map_err(|err| format!("Error al preparar consulta de tickets: {err}"))?;

    let mut tickets: Vec<SessionTicketSummaryDto> = stmt
        .query_map([&cash_session_id], |row| {
            Ok(SessionTicketSummaryDto {
                id: row.get(0)?,
                ticket_number: row.get(1)?,
                sold_at_iso: row.get(2)?,
                cashier_name: row.get(3)?,
                item_count: 0,
                total_cents: row.get(4)?,
                cash_received_cents: row.get(5)?,
                change_given_cents: row.get(6)?,
                status: row.get(7)?,
                print_status: row.get(8)?,
                items: Vec::new(),
            })
        })
        .map_err(|err| format!("Error al consultar tickets: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear tickets: {err}"))?;

    for ticket in &mut tickets {
        let mut item_stmt = connection
            .prepare(
                "SELECT product_name_snapshot, quantity_units_x10k, unit_price_cents, line_total_cents
                 FROM sale_items WHERE sale_id = ?1",
            )
            .map_err(|err| format!("Error al preparar líneas de ticket: {err}"))?;

        ticket.items = item_stmt
            .query_map([&ticket.id], |row| {
                Ok(SessionTicketItemDto {
                    product_name: row.get(0)?,
                    quantity_units_x10k: row.get(1)?,
                    unit_price_cents: row.get(2)?,
                    line_total_cents: row.get(3)?,
                })
            })
            .map_err(|err| format!("Error al consultar líneas de ticket: {err}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|err| format!("Error al mapear líneas de ticket: {err}"))?;

        ticket.item_count = ticket.items.len() as i64;
    }

    Ok(tickets)
}

#[tauri::command]
pub fn void_sale_ticket(
    db: State<'_, DatabaseState>,
    sale_id: String,
    user_id: String,
    authorized_by_user_id: String,
) -> Result<(), String> {
    let mut connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let tx = connection
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|err| format!("Error al iniciar anulación: {err}"))?;

    let now = Utc::now().to_rfc3339();
    let updated = tx
        .execute(
            "UPDATE sales SET status = 'voided', voided_by_user_id = ?1, voided_at = ?2, updated_at = ?2
             WHERE id = ?3 AND status = 'completed'",
            params![authorized_by_user_id, now, sale_id],
        )
        .map_err(|err| format!("Error al anular venta: {err}"))?;

    if updated == 0 {
        return Err("El ticket ya estaba anulado o no existe.".to_string());
    }

    let mut stmt = tx
        .prepare(
            "SELECT product_id, quantity_units_x10k, unit_cost_snapshot_micro_usd
             FROM sale_items WHERE sale_id = ?1 AND product_id IS NOT NULL",
        )
        .map_err(|err| format!("Error al leer ítems de anulación: {err}"))?;

    let items: Vec<(String, i64, i64)> = stmt
        .query_map([&sale_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
        .map_err(|err| format!("Error al consultar ítems de anulación: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear ítems de anulación: {err}"))?;
    drop(stmt);

    for (product_id, qty_x10k, cost_micro_usd) in items {
        tx.execute(
            "INSERT INTO inventory_movements (id, product_id, movement_type, quantity_delta_x10k, unit_cost_snapshot_micro_usd, reference_type, reference_id, user_id, created_at)
             VALUES (?1, ?2, 'sale_void', ?3, ?4, 'sale', ?5, ?6, ?7)",
            params![
                Uuid::now_v7().to_string(),
                product_id,
                qty_x10k,
                cost_micro_usd,
                sale_id,
                user_id,
                now
            ],
        )
        .map_err(|err| format!("Error al revertir Kardex: {err}"))?;
    }

    tx.commit()
        .map_err(|err| format!("Error al confirmar anulación: {err}"))?;
    Ok(())
}
