-- Optional second step, ONLY after publishing incrementalSaves:false in cloud-config.js
-- and confirming no unacknowledged requests need the incremental endpoint.
-- Keeping the unused function is also safe. Never restore an old academic snapshot.
begin;
drop function if exists public.profeflow_save_patch_v1(bigint,jsonb,uuid);
commit;
