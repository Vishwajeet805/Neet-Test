-- Store the canonical, versioned historical result payload alongside indexed summary columns.
-- Existing PDF-summary imports remain readable with result_data = NULL.
alter table public.omr_imported_results
  add column if not exists result_data jsonb;

alter table public.omr_imported_results
  drop constraint if exists omr_imported_results_result_data_object_check;

alter table public.omr_imported_results
  add constraint omr_imported_results_result_data_object_check
  check (result_data is null or jsonb_typeof(result_data) = 'object');

comment on column public.omr_imported_results.result_data is
  'Canonical versioned NEET.practice historical result JSON. NULL means a legacy summary-only import.';
