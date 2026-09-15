/*
# Add commission tracking to appointments

1. Modified tables
- `appointments`: two new columns
  - `commission_pct` numeric (percentage of the service price agreed with the professional, snapshotted at booking time so later edits to the service catalog do not rewrite history)
  - `commission_amount` numeric (reais payable to the professional for this appointment)
- Backfill: existing non-cancelled rows get `commission_amount` computed from their price at the default 50%, so the financial report shows consistent history.

2. Security
- No changes. The new columns are covered by the existing shared RLS policies on `appointments` (single-tenant dataset, client booking screen and admin dashboard must see the same rows).

3. Notes
- Additive only, idempotent, safe to re-run. Realtime already covers this table.
*/

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS commission_pct numeric NOT NULL DEFAULT 50;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS commission_amount numeric NOT NULL DEFAULT 0;

UPDATE appointments
SET commission_amount = ROUND(price * commission_pct / 100)
WHERE commission_amount = 0 AND status <> 'cancelado';
