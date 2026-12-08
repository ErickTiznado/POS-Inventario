use thiserror::Error;

const UNIT_SCALE: i128 = 10_000;
const CENT_TO_MICRO_USD: i128 = 100;
const EL_SALVADOR_IVA_BPS: i128 = 1_300;
const BPS_BASE: i128 = 10_000;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum MoneyError {
    #[error("Purchased units must be greater than zero")]
    NonPositivePurchasedUnits,
    #[error("Cash received ({received_cents}c) is less than total ({total_cents}c)")]
    InsufficientCash {
        total_cents: i64,
        received_cents: i64,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WeightedCostInput {
    pub previous_stock_x10k: i64,
    pub previous_avg_cost_micro_usd: i64,
    pub purchased_units_x10k: i64,
    pub purchase_total_cost_cents: i64,
}

/// Computes the new weighted average unit cost in micro-USD (1/10,000 USD).
/// Negative prior stock is clamped to 0 so historical discrepancies do not distort unit cost.
pub fn compute_weighted_average_unit_cost(input: WeightedCostInput) -> Result<i64, MoneyError> {
    if input.purchased_units_x10k <= 0 {
        return Err(MoneyError::NonPositivePurchasedUnits);
    }

    let safe_prior_stock = i128::from(input.previous_stock_x10k.max(0));
    let prior_value = safe_prior_stock * i128::from(input.previous_avg_cost_micro_usd);
    let purchase_value = i128::from(input.purchase_total_cost_cents) * CENT_TO_MICRO_USD * UNIT_SCALE;
    let total_units = safe_prior_stock + i128::from(input.purchased_units_x10k);

    let rounded = (prior_value + purchase_value + (total_units / 2)) / total_units;
    Ok(rounded as i64)
}

/// Computes El Salvador 13% IVA included inside a tax-inclusive sale total (in cents).
pub fn extract_included_iva_cents(total_cents: i64, is_tax_exempt: bool) -> i64 {
    if is_tax_exempt || total_cents <= 0 {
        return 0;
    }
    let total = i128::from(total_cents);
    let divisor = BPS_BASE + EL_SALVADOR_IVA_BPS;
    let net = (total * BPS_BASE + (divisor / 2)) / divisor;
    (total - net) as i64
}

pub fn compute_cash_change_cents(total_cents: i64, received_cents: i64) -> Result<i64, MoneyError> {
    if received_cents < total_cents {
        return Err(MoneyError::InsufficientCash {
            total_cents,
            received_cents,
        });
    }
    Ok(received_cents - total_cents)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn given_existing_stock_when_purchase_is_recorded_then_weighted_cost_updates_accurately() {
        // Spec 04 BDD: Powerade stock 10 @ $0.6000 + 12 units for $7.80 -> $0.6273
        let result = compute_weighted_average_unit_cost(WeightedCostInput {
            previous_stock_x10k: 100_000,
            previous_avg_cost_micro_usd: 6_000,
            purchased_units_x10k: 120_000,
            purchase_total_cost_cents: 780,
        });
        assert_eq!(result, Ok(6_273));
    }

    #[test]
    fn given_negative_prior_stock_when_purchase_is_recorded_then_prior_stock_clamps_to_zero() {
        // Spec 04 BDD: Marquesote stock -2 @ $0.5000 + 10 units for $6.00 -> $0.6000
        let result = compute_weighted_average_unit_cost(WeightedCostInput {
            previous_stock_x10k: -20_000,
            previous_avg_cost_micro_usd: 5_000,
            purchased_units_x10k: 100_000,
            purchase_total_cost_cents: 600,
        });
        assert_eq!(result, Ok(6_000));
    }

    #[test]
    fn given_taxable_sale_when_extracting_el_salvador_iva_then_returns_included_13_percent() {
        // $1.13 inclusive -> $1.00 net + $0.13 IVA
        assert_eq!(extract_included_iva_cents(113, false), 13);
        assert_eq!(extract_included_iva_cents(113, true), 0);
    }

    #[test]
    fn given_cash_received_when_computing_change_then_validates_sufficiency() {
        assert_eq!(compute_cash_change_cents(775, 1000), Ok(225));
        assert_eq!(
            compute_cash_change_cents(775, 500),
            Err(MoneyError::InsufficientCash {
                total_cents: 775,
                received_cents: 500
            })
        );
    }
}
