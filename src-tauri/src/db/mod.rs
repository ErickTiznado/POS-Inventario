use chrono::Utc;
use rusqlite::{Connection, Result as SqliteResult};
use std::path::Path;
use std::sync::Mutex;

const MIGRATIONS: &[(&str, &str)] = &[(
    "0001_initial_schema",
    include_str!("../../migrations/0001_initial_schema.sql"),
)];

pub struct DatabaseState {
    pub connection: Mutex<Connection>,
}

impl DatabaseState {
    pub fn from_connection(connection: Connection) -> Self {
        Self {
            connection: Mutex::new(connection),
        }
    }
}

pub fn open_wal_database(database_path: &Path) -> SqliteResult<Connection> {
    if let Some(parent) = database_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let connection = Connection::open(database_path)?;
    configure_connection(&connection)?;
    apply_migrations(&connection)?;
    Ok(connection)
}

pub fn open_in_memory_database() -> SqliteResult<Connection> {
    let connection = Connection::open_in_memory()?;
    configure_connection(&connection)?;
    apply_migrations(&connection)?;
    Ok(connection)
}

fn configure_connection(connection: &Connection) -> SqliteResult<()> {
    connection.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA synchronous = NORMAL;
         PRAGMA busy_timeout = 5000;",
    )
}

fn apply_migrations(connection: &Connection) -> SqliteResult<()> {
    connection.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
           version TEXT PRIMARY KEY,
           applied_at TEXT NOT NULL
         );",
    )?;

    for (version, sql) in MIGRATIONS {
        let already_applied: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
            [version],
            |row| row.get(0),
        )?;

        if already_applied {
            continue;
        }

        connection.execute_batch(sql)?;
        connection.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
            [*version, &Utc::now().to_rfc3339()],
        )?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn given_fresh_database_when_migrations_run_then_all_core_tables_and_tracker_exist() {
        let connection = open_in_memory_database().expect("in-memory SQLite should initialize");
        let table_count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
                [],
                |row| row.get(0),
            )
            .expect("table count query should succeed");

        assert_eq!(table_count, 21); // 20 core tables + schema_migrations

        let migration_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| row.get(0))
            .expect("schema_migrations query should succeed");
        assert_eq!(migration_count, 1);
    }

    #[test]
    fn given_already_migrated_database_when_migrations_run_again_then_it_is_idempotent() {
        let connection = open_in_memory_database().expect("in-memory SQLite should initialize");
        apply_migrations(&connection).expect("re-running migrations should be idempotent");
        let migration_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| row.get(0))
            .expect("schema_migrations query should succeed");
        assert_eq!(migration_count, 1);
    }
}
