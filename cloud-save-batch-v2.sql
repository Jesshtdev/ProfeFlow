-- Additive persistence upgrade. Install only after backup and explicit deployment approval.
-- Existing state, academic models, RLS and older RPCs are retained.
begin;
create table if not exists public.profeflow_save_operations (
 user_id uuid not null references auth.users(id), request_id uuid not null,
 expected_revision bigint not null check(expected_revision>=0), payload_hash text not null,
 chunk_count integer not null check(chunk_count between 0 and 512), total_bytes integer not null check(total_bytes between 0 and 67108864),
 receipt jsonb, created_at timestamptz not null default now(), primary key(user_id,request_id)
);
create table if not exists public.profeflow_save_chunks (
 user_id uuid not null, request_id uuid not null, chunk_index integer not null check(chunk_index>=0),
 payload bytea not null check(octet_length(payload)<=196608), primary key(user_id,request_id,chunk_index),
 foreign key(user_id,request_id) references public.profeflow_save_operations(user_id,request_id)
);
alter table public.profeflow_save_operations enable row level security;
alter table public.profeflow_save_chunks enable row level security;
drop policy if exists owner_operations on public.profeflow_save_operations;
drop policy if exists owner_chunks on public.profeflow_save_chunks;
create policy owner_operations on public.profeflow_save_operations to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy owner_chunks on public.profeflow_save_chunks to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
revoke all on public.profeflow_save_operations,public.profeflow_save_chunks from public,anon;
grant select,insert,update on public.profeflow_save_operations to authenticated;
grant select,insert,delete on public.profeflow_save_chunks to authenticated;

create or replace function public.profeflow_apply_patch_v2(p_document jsonb,p_patch jsonb,p_revision bigint,p_saved_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item record; c jsonb; changed jsonb:='{}'; next_array jsonb; problem boolean; result jsonb; overrides jsonb;
 allowed constant text[]:=array['semesters','subjects','groups','students','periods','activities','reviews','submissions','exams','templates','trash','examPlans','justifications','emailDeliveries','independentCourses','importHistory','settings','activeSemesterId','lastReview','gradeScale'];
begin
 if p_patch->>'version' is distinct from '1' or jsonb_typeof(p_patch->'collections') is distinct from 'object' or jsonb_typeof(p_patch->'fields') is distinct from 'object' or jsonb_typeof(p_patch->'removeFields') is distinct from 'array' then raise exception 'Invalid patch' using errcode='22023';end if;
 if exists(select 1 from (select key from jsonb_each(p_patch->'collections') union all select key from jsonb_each(p_patch->'fields') union all select value from jsonb_array_elements_text(p_patch->'removeFields')) k where not(k.key=any(allowed)))
 or exists(select 1 from jsonb_each(p_patch->'fields') f where (p_patch->'collections')?f.key)
 or exists(select 1 from jsonb_array_elements_text(p_patch->'removeFields') r(key) where (p_patch->'collections')?r.key or (p_patch->'fields')?r.key) then raise exception 'Unsupported or overlapping patch fields' using errcode='22023';end if;
 for item in select key,value from jsonb_each(p_patch->'collections') loop
  c:=item.value;
  if jsonb_typeof(coalesce(p_document->item.key,'[]'))<>'array' or jsonb_typeof(c->'put') is distinct from 'object' or jsonb_typeof(c->'append') is distinct from 'array' or jsonb_typeof(c->'remove') is distinct from 'array' or c?'defaults' and (jsonb_typeof(c->'defaults')<>'object' or (c->'defaults')?'id') or c?'order' and jsonb_typeof(c->'order')<>'array' then raise exception 'Invalid collection patch' using errcode='22023';end if;
  -- Imports append history. Retain the original array without aggregating every old row again.
  if c->'put'='{}'::jsonb and c->'remove'='[]'::jsonb and not c?'order' then
   select coalesce(jsonb_agg(coalesce(c->'defaults','{}')||v order by n),'[]') into next_array from jsonb_array_elements(c->'append') with ordinality a(v,n);
   if exists(select 1 from jsonb_array_elements(next_array) a where jsonb_typeof(a)<>'object' or nullif(a->>'id','') is null)
    or exists(select 1 from jsonb_array_elements(next_array) a group by a->>'id' having count(*)>1)
    or exists(select 1 from jsonb_array_elements(next_array) a join jsonb_array_elements(coalesce(p_document->item.key,'[]')) o on a->>'id'=o->>'id') then raise exception 'Duplicate or invalid appended record' using errcode='22023';end if;
   changed:=changed||jsonb_build_object(item.key,coalesce(p_document->item.key,'[]')||next_array);
   continue;
  end if;
  -- Materialize each input once, then join IDs rather than repeatedly scanning large JSON arrays.
  with original as materialized(select v->>'id' id,v,n from jsonb_array_elements(coalesce(p_document->item.key,'[]')) with ordinality o(v,n)),
  edits as materialized(select key id,value v from jsonb_each(c->'put')),
  additions as materialized(select v->>'id' id,v,n from (select coalesce(c->'defaults','{}')||v v,n from jsonb_array_elements(c->'append') with ordinality a(v,n)) a),
  removed as materialized(select value id from jsonb_array_elements_text(c->'remove')),
  requested as materialized(select value id,n from jsonb_array_elements_text(coalesce(c->'order','[]')) with ordinality r(value,n)),
  assembled as materialized(select o.id,coalesce(e.v,o.v) v,o.n from original o left join edits e using(id) where not exists(select 1 from removed r where r.id=o.id) union all select a.id,a.v,a.n+jsonb_array_length(coalesce(p_document->item.key,'[]')) from additions a),
  invalid as(select 1 from edits e left join original o using(id) where o.id is null or e.v->>'id' is distinct from e.id
   union all select 1 from removed r left join original o using(id) left join edits e using(id) where o.id is null or e.id is not null
   union all select 1 from additions a left join original o using(id) where o.id is not null or jsonb_typeof(a.v)<>'object' or nullif(a.id,'') is null
   union all select 1 from assembled where nullif(id,'') is null group by id having count(*)>0
   union all select 1 from assembled group by id having count(*)>1
   union all select 1 where c?'order' and ((select count(*) from requested)<>(select count(*) from assembled) or (select count(distinct id) from requested)<>(select count(*) from assembled))
   union all select 1 from requested r left join assembled a using(id) where c?'order' and a.id is null)
  select coalesce(jsonb_agg(a.v order by case when c?'order' then r.n else a.n end),'[]'),exists(select 1 from invalid) into next_array,problem from assembled a left join requested r on c?'order' and a.id=r.id;
  if problem then raise exception 'Unknown, duplicate or conflicting collection IDs' using errcode='22023';end if;
  changed:=changed||jsonb_build_object(item.key,next_array);
 end loop;
 overrides:=(p_patch->'fields')||changed||jsonb_build_object('revision',p_revision,'updatedAt',p_saved_at);
 select jsonb_object_agg(key,value) into result from (select key,value from jsonb_each(p_document) where not overrides?key and not (p_patch->'removeFields')?key union all select key,value from jsonb_each(overrides)) fields;
 if result->>'version' is distinct from '2' then raise exception 'Invalid document version' using errcode='22023';end if;
 return result;
end;$$;

create or replace function public.profeflow_commit_patch_v2(p_expected bigint,p_patch jsonb,p_request_id uuid,p_hash text,p_chunks integer,p_bytes integer)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare account uuid:=auth.uid(); op public.profeflow_save_operations%rowtype; current_revision bigint; current_document jsonb; saved_at timestamptz:=clock_timestamp(); answer jsonb;
begin
 if account is null or p_expected is null or p_expected<0 or p_request_id is null or p_hash is null then raise exception 'Authentication, revision and request required' using errcode='22023';end if;
 insert into public.profeflow_save_operations(user_id,request_id,expected_revision,payload_hash,chunk_count,total_bytes) values(account,p_request_id,p_expected,p_hash,p_chunks,p_bytes) on conflict do nothing;
 select * into op from public.profeflow_save_operations where user_id=account and request_id=p_request_id for update;
 if op.expected_revision<>p_expected or op.payload_hash<>p_hash or op.chunk_count<>p_chunks or op.total_bytes<>p_bytes then raise exception 'Request token reused with a different payload' using errcode='22023';end if;
 if op.receipt is not null then return op.receipt;end if;
 select revision,document into current_revision,current_document from public.profeflow_state where user_id=account for update;
 if not found then raise exception 'Open the account first' using errcode='22023';end if;
 if current_revision<>p_expected then raise exception 'PROFEFLOW_CONFLICT: another device saved changes' using errcode='40001';end if;
 current_document:=public.profeflow_apply_patch_v2(current_document,p_patch,current_revision+1,saved_at);
 update public.profeflow_state set document=current_document,revision=current_revision+1,updated_at=saved_at,last_request_id=p_request_id where user_id=account;
 answer:=jsonb_build_object('revision',current_revision+1,'requestId',p_request_id,'updatedAt',saved_at);
 update public.profeflow_save_operations set receipt=answer where user_id=account and request_id=p_request_id;
 delete from public.profeflow_save_chunks where user_id=account and request_id=p_request_id;
 return answer;
end;$$;

create or replace function public.profeflow_save_patch_v2(p_expected bigint,p_patch jsonb,p_request_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select public.profeflow_commit_patch_v2(p_expected,p_patch,p_request_id,encode(sha256(convert_to(p_patch::text,'UTF8')),'hex'),0,octet_length(p_patch::text));
$$;

create or replace function public.profeflow_stage_save_v2(p_expected bigint,p_request_id uuid,p_hash text,p_chunks integer,p_bytes integer,p_index integer,p_payload text)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare account uuid:=auth.uid(); op public.profeflow_save_operations%rowtype; bytes bytea; prior bytea;
begin
 if account is null or p_expected is null or p_expected<0 or p_request_id is null or p_hash is null or p_hash!~'^[0-9a-f]{64}$' or p_chunks is null or p_chunks not between 1 and 512 or p_bytes is null or p_bytes not between 1 and 67108864 or p_index is null or p_index not between 0 and p_chunks-1 or p_payload is null then raise exception 'Invalid upload manifest' using errcode='22023';end if;
 bytes:=decode(p_payload,'base64');if octet_length(bytes)>196608 or octet_length(bytes)=0 then raise exception 'Invalid chunk size' using errcode='22023';end if;
 insert into public.profeflow_save_operations(user_id,request_id,expected_revision,payload_hash,chunk_count,total_bytes) values(account,p_request_id,p_expected,p_hash,p_chunks,p_bytes) on conflict do nothing;
 select * into op from public.profeflow_save_operations where user_id=account and request_id=p_request_id for update;
 if op.expected_revision<>p_expected or op.payload_hash<>p_hash or op.chunk_count<>p_chunks or op.total_bytes<>p_bytes then raise exception 'Request token reused with a different manifest' using errcode='22023';end if;
 if op.receipt is not null then return jsonb_build_object('receipt',op.receipt);end if;
 select payload into prior from public.profeflow_save_chunks where user_id=account and request_id=p_request_id and chunk_index=p_index;
 if found and prior<>bytes then raise exception 'Chunk index reused with different data' using errcode='22023';end if;
 insert into public.profeflow_save_chunks(user_id,request_id,chunk_index,payload) values(account,p_request_id,p_index,bytes) on conflict do nothing;
 return jsonb_build_object('requestId',p_request_id,'chunk',p_index,'staged',true);
end;$$;

create or replace function public.profeflow_finish_save_v2(p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare op public.profeflow_save_operations%rowtype; bytes bytea; pieces integer;
begin
 select * into op from public.profeflow_save_operations where user_id=auth.uid() and request_id=p_request_id for update;
 if not found then raise exception 'Upload not found' using errcode='22023';end if;
 if op.receipt is not null then return op.receipt;end if;
 select string_agg(payload,''::bytea order by chunk_index),count(*) into bytes,pieces from public.profeflow_save_chunks where user_id=auth.uid() and request_id=p_request_id;
 if pieces<>op.chunk_count or octet_length(bytes)<>op.total_bytes or encode(sha256(bytes),'hex')<>op.payload_hash then raise exception 'Incomplete or corrupt upload' using errcode='22023';end if;
 return public.profeflow_commit_patch_v2(op.expected_revision,convert_from(bytes,'UTF8')::jsonb,p_request_id,op.payload_hash,op.chunk_count,op.total_bytes);
end;$$;

create or replace function public.profeflow_save_status_v2(p_request_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select coalesce((select jsonb_build_object('requestId',o.request_id,'expected',o.expected_revision,'hash',o.payload_hash,'chunks',o.chunk_count,'bytes',o.total_bytes,'receipt',o.receipt,'uploaded',coalesce((select jsonb_agg(chunk_index order by chunk_index) from public.profeflow_save_chunks c where c.user_id=auth.uid() and c.request_id=o.request_id),'[]')) from public.profeflow_save_operations o where o.user_id=auth.uid() and o.request_id=p_request_id),jsonb_build_object('requestId',p_request_id,'absent',true));
$$;
revoke all on function public.profeflow_apply_patch_v2(jsonb,jsonb,bigint,timestamptz),public.profeflow_commit_patch_v2(bigint,jsonb,uuid,text,integer,integer),public.profeflow_save_patch_v2(bigint,jsonb,uuid),public.profeflow_stage_save_v2(bigint,uuid,text,integer,integer,integer,text),public.profeflow_finish_save_v2(uuid),public.profeflow_save_status_v2(uuid) from public,anon;
grant execute on function public.profeflow_apply_patch_v2(jsonb,jsonb,bigint,timestamptz),public.profeflow_commit_patch_v2(bigint,jsonb,uuid,text,integer,integer),public.profeflow_save_patch_v2(bigint,jsonb,uuid),public.profeflow_stage_save_v2(bigint,uuid,text,integer,integer,integer,text),public.profeflow_finish_save_v2(uuid),public.profeflow_save_status_v2(uuid) to authenticated;
commit;
