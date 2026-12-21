-- Onboarding: the seller can skip the invoice and the contract (a client billed elsewhere,
-- or with no contract). A skipped step counts as done, so the client's file moves on to the
-- link; doing the step later still works.

alter table public.onboardings
  add column invoice_skipped_at timestamptz,
  add column contract_skipped_at timestamptz;
