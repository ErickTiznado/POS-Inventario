use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const MAX_PIN_ATTEMPTS: u8 = 5;
pub const PIN_LOCKOUT_SECONDS: u64 = 30;

#[derive(Debug, Clone)]
struct AttemptRecord {
    failed_count: u8,
    locked_until: Option<Instant>,
}

pub struct PinLockoutTracker {
    records: Mutex<HashMap<String, AttemptRecord>>,
}

impl Default for PinLockoutTracker {
    fn default() -> Self {
        Self::new()
    }
}

impl PinLockoutTracker {
    pub fn new() -> Self {
        Self {
            records: Mutex::new(HashMap::new()),
        }
    }

    pub fn remaining_lockout_seconds(&self, user_id: &str) -> u64 {
        let mut records = self.records.lock().expect("lockout mutex poisoned");
        let Some(record) = records.get_mut(user_id) else {
            return 0;
        };

        let Some(locked_until) = record.locked_until else {
            return 0;
        };

        let now = Instant::now();
        if now >= locked_until {
            record.failed_count = 0;
            record.locked_until = None;
            return 0;
        }

        let remaining = locked_until.saturating_duration_since(now);
        remaining.as_secs().max(1)
    }

    pub fn record_failure(&self, user_id: &str) -> (u8, u64) {
        let mut records = self.records.lock().expect("lockout mutex poisoned");
        let record = records.entry(user_id.to_string()).or_insert(AttemptRecord {
            failed_count: 0,
            locked_until: None,
        });

        record.failed_count = record.failed_count.saturating_add(1);
        if record.failed_count >= MAX_PIN_ATTEMPTS {
            record.locked_until = Some(Instant::now() + Duration::from_secs(PIN_LOCKOUT_SECONDS));
            return (record.failed_count, PIN_LOCKOUT_SECONDS);
        }

        (record.failed_count, 0)
    }

    pub fn record_success(&self, user_id: &str) {
        let mut records = self.records.lock().expect("lockout mutex poisoned");
        records.remove(user_id);
    }
}

pub fn hash_pin(pin: &str) -> Result<String, String> {
    if pin.len() != 4 || !pin.chars().all(|c| c.is_ascii_digit()) {
        return Err("El PIN debe contener exactamente 4 dígitos numéricos.".to_string());
    }
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    argon2
        .hash_password(pin.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|err| format!("Error al cifrar PIN: {err}"))
}

pub fn verify_pin_hash(pin: &str, stored_hash: &str) -> bool {
    let Ok(parsed_hash) = PasswordHash::new(stored_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(pin.as_bytes(), &parsed_hash)
        .is_ok()
}

pub fn derive_initials(full_name: &str) -> String {
    let initials: String = full_name
        .split_whitespace()
        .filter_map(|part| part.chars().next())
        .take(2)
        .collect::<String>()
        .to_uppercase();

    if initials.is_empty() {
        "TB".to_string()
    } else {
        initials
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn given_valid_pin_when_hashed_then_verification_succeeds_only_for_matching_pin() {
        let hash = hash_pin("1234").expect("valid 4-digit pin should hash");
        assert!(verify_pin_hash("1234", &hash));
        assert!(!verify_pin_hash("0000", &hash));
    }

    #[test]
    fn given_five_consecutive_failures_when_tracking_lockout_then_user_is_locked_for_30_seconds() {
        let tracker = PinLockoutTracker::new();
        for attempt in 1..5 {
            let (count, lockout) = tracker.record_failure("user-1");
            assert_eq!(count, attempt);
            assert_eq!(lockout, 0);
        }

        let (count, lockout) = tracker.record_failure("user-1");
        assert_eq!(count, 5);
        assert_eq!(lockout, 30);
        assert!(tracker.remaining_lockout_seconds("user-1") > 0);
    }

    #[test]
    fn given_full_name_when_deriving_initials_then_returns_two_uppercase_letters() {
        assert_eq!(derive_initials("Kevin Bonilla"), "KB");
        assert_eq!(derive_initials("Ana"), "A");
    }
}
