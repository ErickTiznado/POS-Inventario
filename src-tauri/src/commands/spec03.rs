use crate::db::DatabaseState;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InventoryKpiSummaryDto {
    pub active_products_count: i64,
    pub total_units_x10k: i64,
    pub low_stock_count: i64,
    pub inventory_value_cents: Option<i64>,
    pub potential_profit_cents: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InventoryProductRowDto {
    pub id: String,
    pub internal_code: i64,
    pub name: String,
    pub category_id: String,
    pub category_name: String,
    pub supplier_id: String,
    pub supplier_name: String,
    pub barcode_count: i64,
    pub current_stock_x10k: i64,
    pub min_stock_x10k: i64,
    pub sale_price_cents: Option<i64>,
    pub avg_unit_cost_micro_usd: Option<i64>,
    pub margin_bps: Option<i64>,
    pub is_quick_access: bool,
    pub is_tax_exempt: bool,
    pub needs_physical_count: bool,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductBarcodeDto {
    pub id: String,
    pub barcode: String,
    pub label: Option<String>,
    pub created_at_iso: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductPresentationDetailDto {
    pub id: String,
    pub name: String,
    pub units_quantity_x10k: i64,
    pub sale_price_cents: i64,
    pub barcode: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductDetailDto {
    #[serde(flatten)]
    pub row: InventoryProductRowDto,
    pub units_per_package: Option<i64>,
    pub last_package_cost_cents: Option<i64>,
    pub barcodes: Vec<ProductBarcodeDto>,
    pub presentations: Vec<ProductPresentationDetailDto>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertProductInput {
    pub id: Option<String>,
    pub name: String,
    pub category_id: String,
    pub supplier_id: String,
    pub sale_price_cents: Option<i64>,
    pub min_stock_x10k: i64,
    pub units_per_package: Option<i64>,
    pub is_quick_access: bool,
    pub is_tax_exempt: bool,
    pub is_active: bool,
    pub initial_stock_x10k: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertPresentationInput {
    pub id: Option<String>,
    pub product_id: String,
    pub name: String,
    pub units_quantity_x10k: i64,
    pub sale_price_cents: i64,
    pub barcode: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductKardexEntryDto {
    pub id: String,
    pub occurred_at_iso: String,
    pub movement_type: String,
    pub quantity_delta_x10k: i64,
    pub resulting_balance_x10k: i64,
    pub unit_cost_snapshot_micro_usd: Option<i64>,
    pub reference_label: String,
    pub user_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryDto {
    pub id: String,
    pub name: String,
    pub product_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupplierDto {
    pub id: String,
    pub name: String,
    pub phone: Option<String>,
    pub notes: Option<String>,
    pub product_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PagedResultDto<T> {
    pub items: Vec<T>,
    pub total_count: i64,
    pub page: i64,
    pub page_size: i64,
}

fn resolve_actor_role(connection: &Connection, actor_user_id: &str) -> Result<String, String> {
    connection
        .query_row(
            "SELECT role FROM users WHERE id = ?1 AND is_active = 1 AND deleted_at IS NULL",
            [actor_user_id],
            |row| row.get(0),
        )
        .optional()
        .map_err(|err| format!("Error al verificar rol de usuario: {err}"))?
        .ok_or_else(|| "Usuario no autorizado o inactivo.".to_string())
}

fn require_owner_role(connection: &Connection, actor_user_id: &str) -> Result<(), String> {
    let role = resolve_actor_role(connection, actor_user_id)?;
    if role != "owner" {
        return Err("Esta acción requiere permisos de Dueño.".to_string());
    }
    Ok(())
}

fn compute_margin_bps(sale_price_cents: Option<i64>, avg_unit_cost_micro_usd: i64) -> Option<i64> {
    let price_cents = sale_price_cents?;
    if price_cents <= 0 {
        return None;
    }
    let price_micro = price_cents * 100;
    let profit_micro = price_micro - avg_unit_cost_micro_usd;
    Some((profit_micro * 10_000) / price_micro)
}

#[tauri::command]
pub fn get_inventory_kpis(
    db: State<'_, DatabaseState>,
    actor_user_id: String,
) -> Result<InventoryKpiSummaryDto, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let is_owner = resolve_actor_role(&connection, &actor_user_id)? == "owner";

    let (active_count, total_units, low_stock, inv_val, pot_profit): (i64, i64, i64, i64, i64) =
        connection
            .query_row(
                "WITH stocks AS (
                    SELECT product_id, COALESCE(SUM(quantity_delta_x10k), 0) AS qty
                    FROM inventory_movements
                    GROUP BY product_id
                 )
                 SELECT
                    COUNT(*),
                    COALESCE(SUM(COALESCE(s.qty, 0)), 0),
                    COALESCE(SUM(CASE WHEN COALESCE(s.qty, 0) <= p.min_stock_x10k THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN COALESCE(s.qty, 0) > 0 THEN (COALESCE(s.qty, 0) * p.avg_unit_cost_micro_usd) / 1000000 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN COALESCE(s.qty, 0) > 0 AND p.sale_price_cents IS NOT NULL
                        THEN ((COALESCE(s.qty, 0) * (p.sale_price_cents * 100 - p.avg_unit_cost_micro_usd)) / 1000000)
                        ELSE 0 END), 0)
                 FROM products p
                 LEFT JOIN stocks s ON s.product_id = p.id
                 WHERE p.is_active = 1 AND p.deleted_at IS NULL",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
            )
            .map_err(|err| format!("Error al calcular KPIs de inventario: {err}"))?;

    Ok(InventoryKpiSummaryDto {
        active_products_count: active_count,
        total_units_x10k: total_units,
        low_stock_count: low_stock,
        inventory_value_cents: if is_owner { Some(inv_val) } else { None },
        potential_profit_cents: if is_owner { Some(pot_profit) } else { None },
    })
}

#[tauri::command]
pub fn get_inventory_page(
    db: State<'_, DatabaseState>,
    actor_user_id: String,
    query: String,
    filter_chip: String,
    page: i64,
    page_size: i64,
) -> Result<PagedResultDto<InventoryProductRowDto>, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let is_owner = resolve_actor_role(&connection, &actor_user_id)? == "owner";

    let trimmed = query.trim();
    let like_pattern = format!("%{trimmed}%");
    let numeric_code = trimmed.parse::<i64>().ok();
    let safe_page = page.max(1);
    let safe_size = page_size.clamp(10, 100);
    let offset = (safe_page - 1) * safe_size;

    let mut stmt = connection
        .prepare(
            "WITH stocks AS (
                SELECT product_id, COALESCE(SUM(quantity_delta_x10k), 0) AS qty
                FROM inventory_movements
                GROUP BY product_id
             ),
             barcodes AS (
                SELECT product_id, COUNT(*) AS cnt
                FROM product_barcodes
                GROUP BY product_id
             )
             SELECT p.id, p.internal_code, p.name, p.category_id, c.name, p.supplier_id, sup.name,
                    COALESCE(b.cnt, 0) AS barcode_count,
                    COALESCE(s.qty, 0) AS current_stock_x10k,
                    p.min_stock_x10k, p.sale_price_cents, p.avg_unit_cost_micro_usd,
                    p.is_quick_access, p.is_tax_exempt, p.needs_physical_count, p.is_active
             FROM products p
             INNER JOIN categories c ON c.id = p.category_id
             INNER JOIN suppliers sup ON sup.id = p.supplier_id
             LEFT JOIN stocks s ON s.product_id = p.id
             LEFT JOIN barcodes b ON b.product_id = p.id
             WHERE p.deleted_at IS NULL
               AND (?1 = '' OR p.name LIKE ?2 OR (?3 IS NOT NULL AND p.internal_code = ?3))
             ORDER BY p.internal_code ASC",
        )
        .map_err(|err| format!("Error al consultar inventario: {err}"))?;

    let all_rows: Vec<InventoryProductRowDto> = stmt
        .query_map(params![trimmed, like_pattern, numeric_code], |row| {
            let sale_price_cents: Option<i64> = row.get(10)?;
            let avg_cost: i64 = row.get(11)?;
            Ok(InventoryProductRowDto {
                id: row.get(0)?,
                internal_code: row.get(1)?,
                name: row.get(2)?,
                category_id: row.get(3)?,
                category_name: row.get(4)?,
                supplier_id: row.get(5)?,
                supplier_name: row.get(6)?,
                barcode_count: row.get(7)?,
                current_stock_x10k: row.get(8)?,
                min_stock_x10k: row.get(9)?,
                sale_price_cents,
                avg_unit_cost_micro_usd: if is_owner { Some(avg_cost) } else { None },
                margin_bps: if is_owner {
                    compute_margin_bps(sale_price_cents, avg_cost)
                } else {
                    None
                },
                is_quick_access: row.get::<_, i64>(12)? == 1,
                is_tax_exempt: row.get::<_, i64>(13)? == 1,
                needs_physical_count: row.get::<_, i64>(14)? == 1,
                is_active: row.get::<_, i64>(15)? == 1,
            })
        })
        .map_err(|err| format!("Error al ejecutar consulta de inventario: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear inventario: {err}"))?;

    let filtered: Vec<InventoryProductRowDto> = all_rows
        .into_iter()
        .filter(|row| match filter_chip.as_str() {
            "low_stock" => row.current_stock_x10k > 0 && row.current_stock_x10k <= row.min_stock_x10k,
            "out_of_stock" => row.current_stock_x10k == 0,
            "negative_stock" => row.current_stock_x10k < 0,
            "no_barcode" => row.barcode_count == 0,
            "no_price" => row.sale_price_cents.is_none(),
            "needs_count" => row.needs_physical_count,
            "quick_access" => row.is_quick_access,
            _ => true,
        })
        .collect();

    let total_count = filtered.len() as i64;
    let items = filtered
        .into_iter()
        .skip(offset as usize)
        .take(safe_size as usize)
        .collect();

    Ok(PagedResultDto {
        items,
        total_count,
        page: safe_page,
        page_size: safe_size,
    })
}

#[tauri::command]
pub fn upsert_product(
    db: State<'_, DatabaseState>,
    actor_user_id: String,
    payload: UpsertProductInput,
) -> Result<String, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    require_owner_role(&connection, &actor_user_id)?;

    let name = payload.name.trim();
    if name.is_empty() {
        return Err("El nombre del producto es obligatorio.".to_string());
    }
    let now = Utc::now().to_rfc3339();

    if let Some(id) = payload.id {
        connection
            .execute(
                "UPDATE products
                 SET name = ?1, category_id = ?2, supplier_id = ?3, sale_price_cents = ?4,
                     min_stock_x10k = ?5, units_per_package = ?6, is_quick_access = ?7,
                     is_tax_exempt = ?8, is_active = ?9, updated_at = ?10
                 WHERE id = ?11",
                params![
                    name,
                    payload.category_id,
                    payload.supplier_id,
                    payload.sale_price_cents,
                    payload.min_stock_x10k,
                    payload.units_per_package,
                    if payload.is_quick_access { 1 } else { 0 },
                    if payload.is_tax_exempt { 1 } else { 0 },
                    if payload.is_active { 1 } else { 0 },
                    now,
                    id
                ],
            )
            .map_err(|err| format!("Error al actualizar producto: {err}"))?;
        return Ok(id);
    }

    let next_code: i64 = connection
        .query_row(
            "SELECT COALESCE(MAX(internal_code), 0) + 1 FROM products",
            [],
            |row| row.get(0),
        )
        .map_err(|err| format!("Error al calcular código interno: {err}"))?;

    let new_id = Uuid::now_v7().to_string();
    connection
        .execute(
            "INSERT INTO products (id, internal_code, name, category_id, supplier_id, units_per_package, sale_price_cents, min_stock_x10k, is_quick_access, is_tax_exempt, is_active, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)",
            params![
                new_id,
                next_code,
                name,
                payload.category_id,
                payload.supplier_id,
                payload.units_per_package,
                payload.sale_price_cents,
                payload.min_stock_x10k,
                if payload.is_quick_access { 1 } else { 0 },
                if payload.is_tax_exempt { 1 } else { 0 },
                if payload.is_active { 1 } else { 0 },
                now
            ],
        )
        .map_err(|err| format!("Error al crear producto: {err}"))?;

    if let Some(initial_qty) = payload.initial_stock_x10k {
        if initial_qty > 0 {
            connection
                .execute(
                    "INSERT INTO inventory_movements (id, product_id, movement_type, quantity_delta_x10k, unit_cost_snapshot_micro_usd, reference_type, reference_id, user_id, created_at)
                     VALUES (?1, ?2, 'initial_balance', ?3, 0, 'manual', ?2, ?4, ?5)",
                    params![Uuid::now_v7().to_string(), new_id, initial_qty, actor_user_id, now],
                )
                .map_err(|err| format!("Error al registrar saldo inicial: {err}"))?;
        }
    }

    Ok(new_id)
}

#[tauri::command]
pub fn list_categories(
    db: State<'_, DatabaseState>,
    actor_user_id: String,
) -> Result<Vec<CategoryDto>, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let _ = resolve_actor_role(&connection, &actor_user_id)?;

    let mut stmt = connection
        .prepare(
            "SELECT c.id, c.name, COUNT(p.id)
             FROM categories c
             LEFT JOIN products p ON p.category_id = c.id AND p.deleted_at IS NULL
             WHERE c.deleted_at IS NULL
             GROUP BY c.id, c.name
             ORDER BY c.name ASC",
        )
        .map_err(|err| format!("Error al consultar categorías: {err}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(CategoryDto {
                id: row.get(0)?,
                name: row.get(1)?,
                product_count: row.get(2)?,
            })
        })
        .map_err(|err| format!("Error al leer categorías: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear categorías: {err}"))?;

    Ok(rows)
}

#[tauri::command]
pub fn list_suppliers(
    db: State<'_, DatabaseState>,
    actor_user_id: String,
) -> Result<Vec<SupplierDto>, String> {
    let connection = db.connection.lock().map_err(|_| "DB lock error".to_string())?;
    let _ = resolve_actor_role(&connection, &actor_user_id)?;

    let mut stmt = connection
        .prepare(
            "SELECT s.id, s.name, s.phone, s.notes, COUNT(p.id)
             FROM suppliers s
             LEFT JOIN products p ON p.supplier_id = s.id AND p.deleted_at IS NULL
             WHERE s.deleted_at IS NULL
             GROUP BY s.id, s.name, s.phone, s.notes
             ORDER BY s.name ASC",
        )
        .map_err(|err| format!("Error al consultar proveedores: {err}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(SupplierDto {
                id: row.get(0)?,
                name: row.get(1)?,
                phone: row.get(2)?,
                notes: row.get(3)?,
                product_count: row.get(4)?,
            })
        })
        .map_err(|err| format!("Error al leer proveedores: {err}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| format!("Error al mapear proveedores: {err}"))?;

    Ok(rows)
}
