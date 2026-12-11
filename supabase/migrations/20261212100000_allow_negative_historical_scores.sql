-- Keep database validation aligned with the historical import form and parser.
-- Existing imported rows are non-negative under the previous constraint, so this
-- additive change preserves all existing data while permitting legitimate negatives.
alter table public.omr_imported_results
  drop constraint if exists omr_imported_results_score_check;

alter table public.omr_imported_results
  add constraint omr_imported_results_score_range_check
  check (score >= -max_marks and score <= max_marks);
