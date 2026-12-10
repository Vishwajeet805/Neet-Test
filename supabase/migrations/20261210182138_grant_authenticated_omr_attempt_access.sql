-- Allow signed-in students to use the OMR Data API.
-- RLS remains the row-level authorization boundary; anon receives no table access.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.omr_attempts TO authenticated;
REVOKE ALL ON TABLE public.omr_attempts FROM anon;
