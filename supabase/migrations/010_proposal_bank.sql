-- 010 제안서 뱅크 — 분석한 가입제안서를 "플랜 짤 때 다시 쓰는 데이터"로 쌓는다.
--
-- 지금까지는 제안서 한 건이 여러 테이블에 조각으로 흩어져 있었다.
--   coverage_snapshots(암 9카드) · coverage_scores(점수) · samsung_proposals(삼성 9카드 + 설계사·대리점)
--   · raw_coverage_items(치료비 로직이 놓친 담보만)
-- 그래서 "45세 남자 삼성 플랜에 순통치는 몇 %가 넣고 얼마로 넣나" 같은 질문에 답할 수 없었다.
--
-- 새 구조 — 제안서 1건 = proposals 1행, 담보 1줄 = proposal_items 1행.
--   coverage_keys / coverage_rules : 회사마다 다른 담보명을 표준 키(cancer_tx_targeted 등)로 묶는 사전
--   plan_templates(+_items)       : 그렇게 모인 데이터로 만든 추천 플랜을 저장
--   v_plan_* 뷰 · plan_suggest()  : 나이·성별·회사별 가입률·중앙 금액·보험료 — 플랜 짤 때 보는 표
--
-- 개인정보 — 고객·설계사를 알아볼 수 있는 값은 저장하지 않는다.
--   파일명(고객 이름이 들어 있음) · 고객명 · 설계사명(RC) · 대리점명 · 설계번호 X
--   같은 PDF를 두 번 넣지 않도록 PDF 바이트의 SHA-256만 남긴다(file_hash).
--   나이·성별·상품·담보·금액·보험료만 남는다.
--
-- 쓰기 — 사이트(anon/회원)는 log_proposal() 함수 하나로만 넣는다. 테이블 직접 insert 정책은 없다.
-- 읽기 — 회원은 자기가 넣은 제안서만, 집계 뷰는 대시보드(SQL Editor)·service_role만.
--
-- Supabase Dashboard > SQL Editor에서 이 파일 전체를 한 번 실행한다. 여러 번 돌려도 안전하다.

-- ───────────────────────────── 0. 도우미
-- 숫자가 아니면 NULL (잘못된 값 하나 때문에 제안서 전체 insert가 실패하지 않게)
create or replace function public._num(t text)
returns numeric language sql immutable as $$
  select case when t ~ '^-?[0-9]+(\.[0-9]+)?$' then t::numeric end
$$;

-- ───────────────────────────── 1. 담보 사전
create table if not exists public.coverage_keys (
  key        text primary key,                 -- cancer_tx_targeted
  category   text not null,                    -- cancer | circulatory | organ | surgery | care | death | actual | etc
  label      text not null,                    -- 표적항암
  sort       int  not null default 999,
  note       text
);

create table if not exists public.coverage_rules (
  id           bigserial primary key,
  insurer      text not null default '*',      -- '*' = 모든 회사. 회사 전용 규칙(samsung 등)을 공통 규칙보다 먼저 본다
  priority     int  not null,                  -- 작을수록 먼저(구체적인 것 → 넓은 것)
  pattern      text not null,                  -- Postgres 정규식(~). 원문 담보명에 건다
  coverage_key text not null references public.coverage_keys(key) on update cascade,
  active       boolean not null default true,
  note         text,
  created_at   timestamptz not null default now(),
  unique (insurer, pattern)
);
create index if not exists coverage_rules_order_idx on public.coverage_rules (active, priority);

-- ───────────────────────────── 2. 제안서 · 담보
create table if not exists public.proposals (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  file_hash        text not null unique check (file_hash ~ '^[0-9a-f]{64}$'),  -- PDF SHA-256 (중복 방지)
  user_id          uuid references auth.users(id) on delete set null,          -- 넣은 회원(비회원 NULL)
  source           text not null default 'web' check (source in ('web','batch')),
  insurer          text not null,              -- samsung | db | heungkuk | meritz | mirae | ...
  product_name     text,
  product_family   text generated always as (
                     left(regexp_replace(coalesce(product_name,''), '\([^)]*\)|무배당|\s', '', 'g'), 60)
                   ) stored,                   -- 괄호·무배당·공백을 걷은 상품 묶음 이름
  age              smallint check (age between 0 and 110),
  age_band         smallint generated always as ((age / 5) * 5) stored,          -- 40 = 40~44세
  gender           text check (gender in ('M','F')),
  uw_type          text,                       -- 표준 | 간편 | 3.10.5 | 3.5.5 ... (상품명·표지에서 읽은 값)
  pay_years        smallint,                   -- 담보 납기 중 가장 많은 값
  maturity         text,                       -- 담보 만기 중 가장 많은 값(100세 / 20년 ...)
  monthly_premium  int check (monthly_premium >= 0),
  item_count       int,
  grand_total_min  numeric,                    -- 암 치료비 9카드 합(만원, 화면과 같은 값)
  grand_total_max  numeric,
  cards            jsonb,                      -- 9카드 {이름:{min,max}}
  score            numeric,                    -- 담보 가치점수(삼성·메리츠)
  score_detail     jsonb,
  flags            jsonb,                      -- {hasWaiver, hasHospitalCompanionService, fiveTypeCycle ...}
  app_version      text
);
create index if not exists proposals_seg_idx     on public.proposals (insurer, age_band, gender);
create index if not exists proposals_product_idx on public.proposals (insurer, product_family);
create index if not exists proposals_user_idx    on public.proposals (user_id, created_at desc);
create index if not exists proposals_created_idx on public.proposals (created_at);

create table if not exists public.proposal_items (
  id             bigserial primary key,
  proposal_id    uuid not null references public.proposals(id) on delete cascade,
  seq            int  not null,                -- 제안서 안 순서
  raw_name       text not null,                -- 담보명 원문
  coverage_key   text references public.coverage_keys(key) on update cascade,  -- 사전으로 붙인 표준 키(못 찾으면 NULL)
  amount_raw     text,                         -- 가입금액 원문 "1,000만원"
  amount_manwon  numeric,                      -- 가입금액(만원)
  premium_won    int,                          -- 담보 보험료(원)
  period_raw     text,                         -- "20년납 100세만기"
  pay_years      smallint,
  maturity       text,
  renewal        boolean,                      -- 갱신형 여부(이름·납기에 "갱신")
  kind           text,                         -- 추출기 태그: surgery | circulatory | caregiver
  matched        boolean                       -- 암 9카드 로직이 잡았는지(치료비성 담보만, 아니면 NULL)
);
create index if not exists proposal_items_proposal_idx on public.proposal_items (proposal_id);
create index if not exists proposal_items_key_idx      on public.proposal_items (coverage_key);
create index if not exists proposal_items_unclassified_idx on public.proposal_items (raw_name) where coverage_key is null;

-- ───────────────────────────── 3. 저장 플랜
create table if not exists public.plan_templates (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  owner_id           uuid references auth.users(id) on delete cascade default auth.uid(),
  title              text not null,            -- "50대 남 만성질환 · 암통치 실속 + 순통치"
  insurer            text not null,
  product_name       text,
  uw_type            text,
  target_age_min     smallint,
  target_age_max     smallint,
  target_gender      text check (target_gender in ('M','F')),
  monthly_premium    int,                      -- 예시 보험료(원)
  memo               text,                     -- 누구에게 · 왜
  tags               text[] not null default '{}',
  is_shared          boolean not null default false,   -- true면 다른 회원도 본다
  source_proposal_id uuid references public.proposals(id) on delete set null
);
create index if not exists plan_templates_owner_idx on public.plan_templates (owner_id);
create index if not exists plan_templates_find_idx  on public.plan_templates (insurer, target_age_min, target_age_max);

create table if not exists public.plan_template_items (
  id            bigserial primary key,
  template_id   uuid not null references public.plan_templates(id) on delete cascade,
  seq           int  not null,
  coverage_key  text references public.coverage_keys(key) on update cascade,
  coverage_name text not null,
  amount_manwon numeric,
  premium_won   int,
  pay_years     smallint,
  maturity      text,
  note          text                           -- "급여 치료용 — 비통치와 꼭 같이"
);
create index if not exists plan_template_items_tpl_idx on public.plan_template_items (template_id);

-- ───────────────────────────── 4. 담보명 → 표준 키
create or replace function public.coverage_key_for(p_insurer text, p_name text)
returns text language sql stable set search_path = public as $$
  select r.coverage_key
  from public.coverage_rules r
  where r.active
    and (r.insurer = '*' or r.insurer = p_insurer)
    and p_name ~ r.pattern
  order by (r.insurer = '*'), r.priority, r.id
  limit 1
$$;

-- 규칙을 고친 뒤 다시 붙인다. p_all=false면 아직 못 붙인(NULL) 줄만.
create or replace function public.reclassify_coverage(p_all boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.proposal_items i
     set coverage_key = public.coverage_key_for(p.insurer, i.raw_name)
    from public.proposals p
   where p.id = i.proposal_id
     and (p_all or i.coverage_key is null);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.reclassify_coverage(boolean) from public, anon, authenticated;

-- ───────────────────────────── 5. 사이트가 부르는 단 하나의 쓰기 함수
-- payload 예:
-- { "file_hash":"<64 hex>", "insurer":"samsung", "product_name":"...", "age":45, "gender":"M",
--   "uw_type":"3.10.5", "monthly_premium":98000, "grand_total_min":..., "grand_total_max":...,
--   "cards":{...}, "score":72, "score_detail":{...}, "flags":{...}, "app_version":"2026.12.07",
--   "items":[{"name":"...","amount":"1,000만원","amount_manwon":1000,"premium":"10,290",
--             "period":"20년납 100세만기","kind":"surgery","matched":null}, ...] }
-- 같은 file_hash가 이미 있으면 아무것도 바꾸지 않고 그 id를 돌려준다.
create or replace function public.log_proposal(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id    uuid;
  v_hash  text  := lower(p->>'file_hash');
  v_items jsonb := coalesce(p->'items', '[]'::jsonb);
begin
  if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'file_hash required';
  end if;
  if coalesce(p->>'insurer','') !~ '^[a-z]{2,12}$' then
    raise exception 'bad insurer';
  end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 300 then
    raise exception 'bad items';
  end if;

  select id into v_id from public.proposals where file_hash = v_hash;
  if v_id is not null then return v_id; end if;

  insert into public.proposals (
    file_hash, user_id, source, insurer, product_name, age, gender, uw_type, monthly_premium,
    grand_total_min, grand_total_max, cards, score, score_detail, flags, app_version)
  values (
    v_hash,
    auth.uid(),
    case when p->>'source' = 'batch' then 'batch' else 'web' end,
    p->>'insurer',
    left(p->>'product_name', 200),
    case when public._num(p->>'age') between 0 and 110 then public._num(p->>'age')::smallint end,
    case when p->>'gender' in ('M','F') then p->>'gender' end,
    left(p->>'uw_type', 20),
    case when public._num(p->>'monthly_premium') between 0 and 100000000 then public._num(p->>'monthly_premium')::int end,
    public._num(p->>'grand_total_min'),
    public._num(p->>'grand_total_max'),
    case when jsonb_typeof(p->'cards') = 'object' then p->'cards' end,
    public._num(p->>'score'),
    case when jsonb_typeof(p->'score_detail') = 'object' then p->'score_detail' end,
    case when jsonb_typeof(p->'flags') = 'object' then p->'flags' end,
    left(p->>'app_version', 40))
  on conflict (file_hash) do nothing
  returning id into v_id;

  if v_id is null then            -- 동시에 같은 파일이 들어온 경우
    select id into v_id from public.proposals where file_hash = v_hash;
    return v_id;
  end if;

  insert into public.proposal_items (
    proposal_id, seq, raw_name, amount_raw, amount_manwon, premium_won, period_raw,
    pay_years, maturity, renewal, kind, matched, coverage_key)
  select
    v_id,
    e.ord::int,
    left(e.v->>'name', 200),
    left(e.v->>'amount', 60),
    public._num(e.v->>'amount_manwon'),
    case when public._num(regexp_replace(coalesce(e.v->>'premium',''), '[^0-9]', '', 'g')) < 100000000
         then public._num(regexp_replace(coalesce(e.v->>'premium',''), '[^0-9]', '', 'g'))::int end,
    left(e.v->>'period', 60),
    public._num(substring(e.v->>'period' from '([0-9]{1,3})\s*년\s*납'))::smallint,
    coalesce(substring(e.v->>'period' from '([0-9]{1,3}\s*세)\s*만기'),
             substring(e.v->>'period' from '([0-9]{1,3}\s*년)\s*만기')),
    (coalesce(e.v->>'name','') || ' ' || coalesce(e.v->>'period','')) ~ '(^|[^비])갱신형|[0-9]+\s*년\s*갱신|자동갱신',
    left(e.v->>'kind', 20),
    case when e.v->>'matched' in ('true','false') then (e.v->>'matched')::boolean end,
    public.coverage_key_for(p->>'insurer', e.v->>'name')
  from jsonb_array_elements(v_items) with ordinality as e(v, ord)
  where length(coalesce(e.v->>'name','')) between 2 and 200;

  update public.proposals pr set
    item_count = s.n,
    pay_years  = s.pay_years,
    maturity   = s.maturity
  from (
    select count(*)::int as n,
           mode() within group (order by pay_years) filter (where pay_years is not null) as pay_years,
           mode() within group (order by maturity)  filter (where maturity  is not null) as maturity
    from public.proposal_items where proposal_id = v_id
  ) s
  where pr.id = v_id;

  return v_id;
end $$;
revoke all on function public.log_proposal(jsonb) from public;
grant execute on function public.log_proposal(jsonb) to anon, authenticated;

-- 회원이 자기 제안서를 플랜으로 저장한다(담보 줄을 그대로 복사)
create or replace function public.save_plan_from_proposal(p_proposal uuid, p_title text, p_memo text default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_tpl uuid; pr public.proposals;
begin
  select * into pr from public.proposals where id = p_proposal;   -- RLS: 본인 제안서만 보인다
  if pr.id is null then raise exception 'proposal not found'; end if;
  insert into public.plan_templates (title, insurer, product_name, uw_type, target_age_min, target_age_max,
                                     target_gender, monthly_premium, memo, source_proposal_id)
  values (p_title, pr.insurer, pr.product_name, pr.uw_type, pr.age_band, pr.age_band + 4,
          pr.gender, pr.monthly_premium, p_memo, pr.id)
  returning id into v_tpl;
  insert into public.plan_template_items (template_id, seq, coverage_key, coverage_name, amount_manwon, premium_won, pay_years, maturity)
  select v_tpl, seq, coverage_key, raw_name, amount_manwon, premium_won, pay_years, maturity
  from public.proposal_items where proposal_id = pr.id order by seq;
  return v_tpl;
end $$;
revoke all on function public.save_plan_from_proposal(uuid, text, text) from public, anon;
grant execute on function public.save_plan_from_proposal(uuid, text, text) to authenticated;

-- ───────────────────────────── 6. RLS
alter table public.coverage_keys       enable row level security;
alter table public.coverage_rules      enable row level security;
alter table public.proposals           enable row level security;
alter table public.proposal_items      enable row level security;
alter table public.plan_templates      enable row level security;
alter table public.plan_template_items enable row level security;

-- 담보 사전은 누구나 읽는다(공개 정보). 고치기는 대시보드에서만.
drop policy if exists "coverage_keys read" on public.coverage_keys;
create policy "coverage_keys read" on public.coverage_keys for select to anon, authenticated using (true);
drop policy if exists "coverage_rules read" on public.coverage_rules;
create policy "coverage_rules read" on public.coverage_rules for select to anon, authenticated using (true);

-- 제안서: 회원은 자기가 넣은 것만 본다. insert는 log_proposal()만.
drop policy if exists "proposals read own" on public.proposals;
create policy "proposals read own" on public.proposals for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "proposal_items read own" on public.proposal_items;
create policy "proposal_items read own" on public.proposal_items for select to authenticated
  using (exists (select 1 from public.proposals p where p.id = proposal_id and p.user_id = auth.uid()));

-- 플랜: 내 것은 다, 공유된 것은 읽기만
drop policy if exists "plan_templates read" on public.plan_templates;
create policy "plan_templates read" on public.plan_templates for select to authenticated
  using (owner_id = auth.uid() or is_shared);
drop policy if exists "plan_templates write own" on public.plan_templates;
create policy "plan_templates write own" on public.plan_templates for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "plan_template_items read" on public.plan_template_items;
create policy "plan_template_items read" on public.plan_template_items for select to authenticated
  using (exists (select 1 from public.plan_templates t where t.id = template_id and (t.owner_id = auth.uid() or t.is_shared)));
drop policy if exists "plan_template_items write own" on public.plan_template_items;
create policy "plan_template_items write own" on public.plan_template_items for all to authenticated
  using (exists (select 1 from public.plan_templates t where t.id = template_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from public.plan_templates t where t.id = template_id and t.owner_id = auth.uid()));

-- ───────────────────────────── 7. 플랜 짤 때 보는 뷰(대시보드 전용)
-- 7-1 세그먼트(회사·상품·5세 구간·성별)별 담보 가입률과 금액
--     한 제안서에 같은 키가 여러 줄이면(표적 1천 + 표적 2천) 합쳐서 한 번으로 센다.
create or replace view public.v_plan_coverage_stats with (security_invoker = true) as
with per_prop as (
  select p.id, p.insurer, p.product_family, p.age_band, coalesce(p.gender,'-') as gender,
         i.coverage_key, sum(i.amount_manwon) as amount_manwon, sum(i.premium_won) as premium_won
  from public.proposals p
  join public.proposal_items i on i.proposal_id = p.id
  where i.coverage_key is not null
  group by 1,2,3,4,5,6
),
seg as (
  select insurer, product_family, age_band, coalesce(gender,'-') as gender, count(*) as n_proposals
  from public.proposals group by 1,2,3,4
)
select x.insurer, x.product_family, x.age_band, x.gender, k.category, x.coverage_key, k.label,
       s.n_proposals,
       count(*)                                                        as n_with,
       round(100.0 * count(*) / s.n_proposals, 1)                     as attach_pct,
       percentile_cont(0.25) within group (order by x.amount_manwon)  as amount_p25,
       percentile_cont(0.5)  within group (order by x.amount_manwon)  as amount_p50,
       percentile_cont(0.75) within group (order by x.amount_manwon)  as amount_p75,
       percentile_cont(0.5)  within group (order by x.premium_won)    as premium_p50
from per_prop x
join seg s using (insurer, product_family, age_band, gender)
join public.coverage_keys k on k.key = x.coverage_key
group by x.insurer, x.product_family, x.age_band, x.gender, k.category, x.coverage_key, k.label, s.n_proposals, k.sort;

-- 7-2 담보 단가 — 가입금액 1천만원당 월 보험료(나이·성별·납기별 중앙값). 설계 전 보험료 가늠용.
create or replace view public.v_plan_unit_premium with (security_invoker = true) as
select p.insurer, i.coverage_key, k.label, p.age, coalesce(p.gender,'-') as gender, i.pay_years, i.renewal,
       count(*) as n,
       round(percentile_cont(0.5) within group (order by i.premium_won * 1000.0 / i.amount_manwon)::numeric, 0) as premium_per_10m_p50,
       min(i.premium_won * 1000.0 / i.amount_manwon)::int as premium_per_10m_min,
       max(i.premium_won * 1000.0 / i.amount_manwon)::int as premium_per_10m_max
from public.proposals p
join public.proposal_items i on i.proposal_id = p.id
join public.coverage_keys k on k.key = i.coverage_key
where i.amount_manwon > 0 and i.premium_won > 0 and p.age is not null
group by p.insurer, i.coverage_key, k.label, p.age, coalesce(p.gender,'-'), i.pay_years, i.renewal;

-- 7-3 같이 들어가는 담보 — A를 넣은 제안서 중 B도 넣은 비율(조합 찾기)
create or replace view public.v_plan_pairs with (security_invoker = true) as
with pk as (
  select distinct p.insurer, p.id, i.coverage_key
  from public.proposals p join public.proposal_items i on i.proposal_id = p.id
  where i.coverage_key is not null
),
base as (select insurer, coverage_key, count(*) as n from pk group by 1,2)
select a.insurer, a.coverage_key as key_a, b.coverage_key as key_b,
       count(*) as n_both, ba.n as n_a,
       round(100.0 * count(*) / ba.n, 1) as pct_b_given_a
from pk a
join pk b on b.id = a.id and b.coverage_key <> a.coverage_key
join base ba on ba.insurer = a.insurer and ba.coverage_key = a.coverage_key
group by a.insurer, a.coverage_key, b.coverage_key, ba.n;

-- 7-4 세그먼트 요약 — 건수·보험료 분포·담보 수
create or replace view public.v_plan_segments with (security_invoker = true) as
select insurer, product_family, uw_type, age_band, coalesce(gender,'-') as gender,
       count(*) as n,
       percentile_cont(0.25) within group (order by monthly_premium) as premium_p25,
       percentile_cont(0.5)  within group (order by monthly_premium) as premium_p50,
       percentile_cont(0.75) within group (order by monthly_premium) as premium_p75,
       round(avg(item_count), 1) as avg_items,
       percentile_cont(0.5)  within group (order by grand_total_max) as cancer_total_p50,
       max(created_at) as last_seen
from public.proposals
group by 1,2,3,4,5;

-- 7-5 아직 사전에 없는 담보명 — 많이 나온 순. 여기 보고 coverage_rules를 채운다.
create or replace view public.v_unclassified_items with (security_invoker = true) as
select p.insurer, i.raw_name, count(*) as n, count(distinct p.id) as n_proposals,
       min(i.amount_raw) as amount_example, max(p.created_at) as last_seen
from public.proposal_items i join public.proposals p on p.id = i.proposal_id
where i.coverage_key is null
group by p.insurer, i.raw_name;

revoke all on public.v_plan_coverage_stats, public.v_plan_unit_premium, public.v_plan_pairs,
              public.v_plan_segments, public.v_unclassified_items from public, anon, authenticated;
grant select on public.v_plan_coverage_stats, public.v_plan_unit_premium, public.v_plan_pairs,
                public.v_plan_segments, public.v_unclassified_items to service_role;

-- 7-6 플랜 초안 — 나이(±창)·성별·회사로 가입률 높은 담보부터, 중앙 금액·보험료를 쌓아 예산까지
--   select * from public.plan_suggest('samsung', 45, 'M', 100000);
create or replace function public.plan_suggest(
  p_insurer text, p_age int, p_gender text default null,
  p_budget int default null, p_age_window int default 3, p_min_attach numeric default 20)
returns table (rank int, category text, coverage_key text, label text, n_proposals bigint,
               attach_pct numeric, amount_p50 numeric, premium_p50 numeric, cum_premium numeric)
language sql stable security invoker set search_path = public as $$
  with pool as (
    select p.id from public.proposals p
    where p.insurer = p_insurer
      and p.age between p_age - p_age_window and p_age + p_age_window
      and (p_gender is null or p.gender = p_gender)
  ),
  per_prop as (
    select i.proposal_id, i.coverage_key, sum(i.amount_manwon) as amt, sum(i.premium_won) as prem
    from public.proposal_items i join pool on pool.id = i.proposal_id
    where i.coverage_key is not null
    group by 1,2
  ),
  agg as (
    select k.category, x.coverage_key, k.label, k.sort,
           (select count(*) from pool) as n_pool,
           round(100.0 * count(*) / nullif((select count(*) from pool),0), 1) as attach_pct,
           percentile_cont(0.5) within group (order by x.amt)  as amount_p50,
           percentile_cont(0.5) within group (order by x.prem) as premium_p50
    from per_prop x join public.coverage_keys k on k.key = x.coverage_key
    group by k.category, x.coverage_key, k.label, k.sort
  ),
  ranked as (
    select *, row_number() over (order by attach_pct desc, sort) as rk,
           sum(coalesce(premium_p50,0)) over (order by attach_pct desc, sort) as cum
    from agg where attach_pct >= p_min_attach
  )
  select rk::int, category, coverage_key, label, n_pool, attach_pct,
         amount_p50::numeric, premium_p50::numeric, cum::numeric
  from ranked
  where p_budget is null or cum <= p_budget
  order by rk
$$;
revoke all on function public.plan_suggest(text,int,text,int,int,numeric) from public, anon, authenticated;

-- ───────────────────────────── 8. 담보 사전 씨앗
-- 앱 설정 파일(js/*_config.js 등)의 담보명 300여 개로 맞춰 본 규칙. 못 잡는 이름은
-- v_unclassified_items에 쌓이니 그걸 보고 행을 더한 뒤 select public.reclassify_coverage();
insert into public.coverage_keys (key, category, label, sort) values
  ('cancer_dx','cancer','암 진단비',10), ('minor_cancer_dx','cancer','유사암 진단비',11),
  ('cancer_tx_bundle','cancer','암 통합·주요치료비',20), ('cancer_tx_special','cancer','암 특정치료비',21),
  ('minor_cancer_tx','cancer','유사암 치료비',22), ('cancer_chemo_radio','cancer','항암방사선·약물',23),
  ('cancer_surgery','cancer','암 수술비',24), ('cancer_tx_targeted','cancer','표적항암',25),
  ('cancer_tx_immune','cancer','면역항암',26), ('cancer_tx_proton','cancer','양성자 방사선',27),
  ('cancer_tx_heavy','cancer','중입자 방사선',28), ('cancer_tx_imrt','cancer','세기조절·정위 방사선',29),
  ('cancer_tx_robot','cancer','다빈치·로봇 수술',30), ('cancer_tx_hormone','cancer','항암호르몬',31),
  ('living_cost','cancer','치료 생활비',32),
  ('brain_dx','circulatory','뇌 진단비',40), ('heart_dx','circulatory','심장 진단비',41),
  ('circ_dx','circulatory','순환계 진단비',42), ('circ_tx','circulatory','순환계·2대 치료비',43),
  ('klk_tx','organ','간폐신 통합치료비',50),
  ('surgery_1to5','surgery','1–5종 수술비',60), ('surgery_1to8','surgery','1–8종 수술비',61),
  ('surgery_nx','surgery','N대 질병 수술비',62), ('surgery_disease','surgery','질병 수술비',63),
  ('surgery_injury','surgery','상해 수술비',64), ('surgery_other','surgery','기타 수술비',65),
  ('caregiver','care','간병',70), ('hosp_daily','care','입원일당',71), ('hosp_tx','care','입원치료비',72),
  ('dementia','care','치매',73),
  ('death','death','사망',80), ('disability','death','후유장해',81),
  ('actual_loss','actual','실손',90),
  ('driver','etc','운전자·법률',95), ('waiver','etc','납입면제',96),
  ('dx_other','etc','기타 진단비',98), ('tx_other','etc','기타 치료비',99)
on conflict (key) do update set category = excluded.category, label = excluded.label, sort = excluded.sort;

insert into public.coverage_rules (insurer, priority, pattern, coverage_key) values
  ('*', 10, '양성자', 'cancer_tx_proton'),
  ('*', 11, '중입자', 'cancer_tx_heavy'),
  ('*', 12, '세기조절|정위\s*방사선', 'cancer_tx_imrt'),
  ('*', 13, '다빈치|로봇', 'cancer_tx_robot'),
  ('*', 14, '면역\s*항암', 'cancer_tx_immune'),
  ('*', 15, '표적\s*항암', 'cancer_tx_targeted'),
  ('*', 16, '호르몬', 'cancer_tx_hormone'),
  ('*', 20, '간\s*[·.,]?\s*폐\s*[·.,]?\s*신', 'klk_tx'),
  ('*', 21, '(순환계|심뇌|뇌심|뇌·심|2대|심장|뇌혈관).*(통합|주요|핵심)\s*치료비', 'circ_tx'),
  ('*', 22, '^[^가-힣]*(종합병원\s*|상급종합병원\s*)?(유사암|소액암).*(치료|수술)', 'minor_cancer_tx'),
  ('*', 23, '암.*(통합|주요)\s*치료비|통합치료비\(.*(실속|표준|고급)', 'cancer_tx_bundle'),
  ('*', 24, '암.*특정\s*치료비', 'cancer_tx_special'),
  ('*', 25, '생활비', 'living_cost'),
  ('*', 30, '항암\s*·?\s*(방사선|약물)|방사선.*약물', 'cancer_chemo_radio'),
  ('*', 31, '암\s*수술비', 'cancer_surgery'),
  ('*', 40, '(유사암|소액암|갑상선암|기타피부암|제자리암|경계성).*진단', 'minor_cancer_dx'),
  ('*', 41, '암.*진단', 'cancer_dx'),
  ('*', 50, '(뇌혈관|뇌졸중|뇌출혈|뇌경색).*진단', 'brain_dx'),
  ('*', 51, '(허혈|심근경색|심장|부정맥).*진단', 'heart_dx'),
  ('*', 52, '순환계.*진단', 'circ_dx'),
  ('*', 60, '1\s*[-~]\s*5\s*종', 'surgery_1to5'),
  ('*', 61, '1\s*[-~]\s*8\s*종', 'surgery_1to8'),
  ('*', 62, '[0-9]{2,3}\s*대.*수술', 'surgery_nx'),
  ('*', 63, '질병.*수술비', 'surgery_disease'),
  ('*', 64, '상해.*수술비|골절.*수술', 'surgery_injury'),
  ('*', 65, '수술비', 'surgery_other'),
  ('*', 70, '간병', 'caregiver'),
  ('*', 71, '입원\s*일당|입원비', 'hosp_daily'),
  ('*', 72, '입원\s*치료비', 'hosp_tx'),
  ('*', 73, '치매', 'dementia'),
  ('*', 80, '사망', 'death'),
  ('*', 81, '후유장해', 'disability'),
  ('*', 82, '실손|의료비', 'actual_loss'),
  ('*', 84, '벌금|변호사|교통사고처리|운전', 'driver'),
  ('*', 85, '납입면제', 'waiver'),
  ('*', 98, '진단비', 'dx_other'),
  ('*', 99, '치료비', 'tx_other')
on conflict (insurer, pattern) do update set priority = excluded.priority, coverage_key = excluded.coverage_key;
