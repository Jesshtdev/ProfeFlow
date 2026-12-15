-- Apply ONLY after disabling the opt-in v2 client and exporting pending operations.
-- This preserves academic data, staged chunks and durable receipts for recovery.
-- Existing v1/v2 snapshot RPCs and profeflow_save_patch_v1 remain available.
begin;
revoke execute on function public.profeflow_save_patch_v2(bigint,jsonb,uuid),
 public.profeflow_stage_save_v2(bigint,uuid,text,integer,integer,integer,text),
 public.profeflow_finish_save_v2(uuid),public.profeflow_save_status_v2(uuid),
 public.profeflow_commit_patch_v2(bigint,jsonb,uuid,text,integer,integer),
 public.profeflow_apply_patch_v2(jsonb,jsonb,bigint,timestamptz) from authenticated,anon,public;
revoke insert,update on public.profeflow_save_operations from authenticated;
revoke insert,delete on public.profeflow_save_chunks from authenticated;
commit;
