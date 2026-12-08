use rusqlite::{Connection, Result as SqliteResult};
use std::path::Path;

const INITIAL_SCHEMA_SQL: &str = include_str!("../../migrations/0001_initial_schema.sql");

pub fn open_wal_database(database_path: &Path) -> SqliteResult<Connection> {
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
    connection.execute_batch(INITIAL_SCHEMA_SQL)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn given_fresh_database_when_migrations_run_then_all_core_tables_exist() {
        let connection = open_in_memory_database().expect("in-memory SQLite should initialize");
        let table_count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
                [],
                |row| row.get(0),
            )
            .expect("table count query should succeed");

        assert_eq!(table_count, 20);
    }
}
