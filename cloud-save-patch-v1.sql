-- Additive, opt-in deployment. Does not change tables, RLS, old RPCs or grades.
begin;
create or replace function public.profeflow_save_patch_v1(p_expected bigint, p_patch jsonb, p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 account uuid := auth.uid(); current_row public.profeflow_state%rowtype;
 changed jsonb := '{}'::jsonb; next_document jsonb; item record; c jsonb;
 original_array jsonb; original_ids jsonb; appended_array jsonb; next_array jsonb; saved_at timestamptz;
 allowed constant text[] := array['semesters','subjects','groups','students','periods','activities','reviews','submissions','exams','templates','trash','examPlans','justifications','emailDeliveries','independentCourses','importHistory','settings','activeSemesterId','lastReview','gradeScale'];
begin
 if account is null or p_expected is null or p_expected < 0 or p_request_id is null then raise exception 'Authentication, revision and request required'; end if;
 if p_patch is null or p_patch->>'version' is distinct from '1' or jsonb_typeof(p_patch->'collections') is distinct from 'object' or jsonb_typeof(p_patch->'fields') is distinct from 'object' or jsonb_typeof(p_patch->'removeFields') is distinct from 'array' then raise exception 'Invalid patch'; end if;
 select * into current_row from public.profeflow_state where user_id=account for update;
 if not found then raise exception 'Open or create the account before applying changes'; end if;
 if current_row.last_request_id=p_request_id and current_row.revision=p_expected+1 then
  return jsonb_build_object('revision',current_row.revision,'requestId',p_request_id,'updatedAt',current_row.updated_at);
 end if;
 if current_row.revision is distinct from p_expected then raise exception 'PROFEFLOW_CONFLICT: another device saved changes' using errcode='40001'; end if;
 for item in select key from jsonb_each(p_patch->'fields') union all select key from jsonb_each(p_patch->'collections') union all select value #>> '{}' from jsonb_array_elements(p_patch->'removeFields') loop
  if not (item.key=any(allowed)) then raise exception 'Unsupported document field'; end if;
 end loop;
 if exists(select 1 from jsonb_each(p_patch->'fields') f where (p_patch->'collections') ? f.key)
 or exists(select 1 from jsonb_array_elements_text(p_patch->'removeFields') r(key) where (p_patch->'collections') ? r.key or (p_patch->'fields') ? r.key) then raise exception 'Overlapping changes'; end if;
 for item in select key,value from jsonb_each(p_patch->'collections') loop
  c:=item.value; original_array:=coalesce(current_row.document->item.key,'[]'::jsonb);
  if jsonb_typeof(original_array)<>'array' or jsonb_typeof(c->'put') is distinct from 'object' or jsonb_typeof(c->'append') is distinct from 'array' or jsonb_typeof(c->'remove') is distinct from 'array' then raise exception 'Invalid collection patch'; end if;
  if c ? 'defaults' and (jsonb_typeof(c->'defaults')<>'object' or (c->'defaults') ? 'id') then raise exception 'Invalid shared fields'; end if;
  select coalesce(jsonb_agg(coalesce(c->'defaults','{}'::jsonb)||value order by ordinality),'[]'::jsonb) into appended_array from jsonb_array_elements(c->'append') with ordinality;
  select coalesce(jsonb_object_agg(value->>'id',true),'{}'::jsonb) into original_ids from jsonb_array_elements(original_array);
  if exists(select 1 from jsonb_each(c->'put') p where p.value->>'id' is distinct from p.key or not original_ids ? p.key) then raise exception 'Unknown replacement record'; end if;
  if exists(select 1 from jsonb_array_elements_text(c->'remove') r(id) where not original_ids ? r.id or (c->'put') ? r.id) then raise exception 'Invalid removal'; end if;
  if exists(select 1 from jsonb_array_elements(appended_array) a where jsonb_typeof(a)<>'object' or nullif(a->>'id','') is null or original_ids ? (a->>'id')) then raise exception 'Duplicate or invalid appended record'; end if;
  select coalesce(jsonb_agg(value order by position),'[]'::jsonb) into next_array from (
   select coalesce(c->'put'->(o.value->>'id'),o.value) value,o.ordinality position from jsonb_array_elements(original_array) with ordinality o(value,ordinality) where not (c->'remove') ? (o.value->>'id')
   union all select a.value,jsonb_array_length(original_array)+a.ordinality from jsonb_array_elements(appended_array) with ordinality a(value,ordinality)
  ) assembled;
  if (select count(*) from jsonb_array_elements(next_array)) <> (select count(distinct value->>'id') from jsonb_array_elements(next_array)) then raise exception 'Duplicate collection IDs'; end if;
  if c ? 'order' then
   if jsonb_typeof(c->'order')<>'array' or jsonb_array_length(c->'order')<>jsonb_array_length(next_array) or exists(select 1 from jsonb_array_elements_text(c->'order') x(id) where not exists(select 1 from jsonb_array_elements(next_array) a where a->>'id'=x.id)) or (select count(distinct value) from jsonb_array_elements_text(c->'order'))<>jsonb_array_length(next_array) then raise exception 'Invalid record order'; end if;
   select coalesce(jsonb_agg(a.value order by x.ordinality),'[]'::jsonb) into next_array from jsonb_array_elements_text(c->'order') with ordinality x(id,ordinality) join jsonb_array_elements(next_array) a(value) on a.value->>'id'=x.id;
  end if;
  changed:=changed||jsonb_build_object(item.key,next_array);
 end loop;
 next_document:=current_row.document || (p_patch->'fields') || changed;
 for item in select value from jsonb_array_elements_text(p_patch->'removeFields') loop next_document:=next_document-item.value; end loop;
 if next_document->>'version' is distinct from '2' then raise exception 'Invalid document version'; end if;
 saved_at:=now();next_document:=next_document||jsonb_build_object('revision',current_row.revision+1,'updatedAt',saved_at);
 update public.profeflow_state set document=next_document,revision=current_row.revision+1,updated_at=saved_at,last_request_id=p_request_id where user_id=account;
 return jsonb_build_object('revision',current_row.revision+1,'requestId',p_request_id,'updatedAt',saved_at);
end; $$;
revoke all on function public.profeflow_save_patch_v1(bigint,jsonb,uuid) from public,anon;
grant execute on function public.profeflow_save_patch_v1(bigint,jsonb,uuid) to authenticated;
commit;
