-- Read-only installation checks. Does not touch academic records or pending uploads.
select name,to_regprocedure(name) is not null as installed from (values
 ('public.profeflow_save_patch_v2(bigint,jsonb,uuid)'),
 ('public.profeflow_stage_save_v2(bigint,uuid,text,integer,integer,integer,text)'),
 ('public.profeflow_finish_save_v2(uuid)'),
 ('public.profeflow_save_status_v2(uuid)'),
 ('public.profeflow_commit_patch_v2(bigint,jsonb,uuid,text,integer,integer)'),
 ('public.profeflow_apply_patch_v2(jsonb,jsonb,bigint,timestamptz)')
) functions(name);
select relname,relrowsecurity from pg_class
where oid in (to_regclass('public.profeflow_save_operations'),to_regclass('public.profeflow_save_chunks'),to_regclass('public.profeflow_state'));
select tablename,policyname,roles,qual,with_check from pg_policies
where schemaname='public' and tablename in ('profeflow_save_operations','profeflow_save_chunks');
