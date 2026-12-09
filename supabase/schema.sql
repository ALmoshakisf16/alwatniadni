-- =========================================================
-- منصة صفحات الهبوط — شغّل هذا الملف كاملاً في Supabase → SQL Editor
-- =========================================================

-- 1) جدول الصفحات
create table if not exists public.landing_pages (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,                      -- اسم داخلي للتمييز (لا يظهر للزائر)
  slug             text not null unique,               -- رابط الصفحة: domain.com/<slug>
  image_url        text not null,                      -- الصورة اللي هي محتوى الصفحة
  image_path       text,                               -- مسار الصورة في التخزين (للحذف)
  whatsapp         text not null,                      -- رقم الواتساب بالصيغة الدولية بدون +
  whatsapp_message text,                               -- رسالة جاهزة (اختياري)
  button_text      text not null default 'تواصل معنا',
  snap_pixel_id    text,
  tiktok_pixel_id  text,
  meta_pixel_id    text,
  btn_x            real not null default 50,
  btn_y            real not null default 90,
  btn_w            real not null default 88,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint slug_format check (slug ~ '^[a-z0-9-]{3,40}$'),
  constraint whatsapp_format check (whatsapp ~ '^[0-9]{8,15}$')
);

-- تحديث updated_at تلقائياً
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists landing_pages_touch on public.landing_pages;
create trigger landing_pages_touch before update on public.landing_pages
for each row execute function public.touch_updated_at();

-- 2) الصلاحيات (RLS)
alter table public.landing_pages enable row level security;

-- الزوار: يقرؤون الصفحات المفعّلة فقط
drop policy if exists "public read active" on public.landing_pages;
create policy "public read active" on public.landing_pages
  for select to anon using (is_active = true);

-- المدير (المستخدم المسجّل دخوله): صلاحية كاملة
-- مهم: عطّل التسجيل العام من Authentication → Sign In / Providers → Allow new users to sign up = OFF
drop policy if exists "admin full access" on public.landing_pages;
create policy "admin full access" on public.landing_pages
  for all to authenticated using (true) with check (true);

-- 3) تخزين الصور (Bucket عام للقراءة)
insert into storage.buckets (id, name, public)
values ('landing-images', 'landing-images', true)
on conflict (id) do update set public = true;

drop policy if exists "admin upload images" on storage.objects;
create policy "admin upload images" on storage.objects
  for insert to authenticated with check (bucket_id = 'landing-images');

drop policy if exists "admin update images" on storage.objects;
create policy "admin update images" on storage.objects
  for update to authenticated using (bucket_id = 'landing-images');

drop policy if exists "admin delete images" on storage.objects;
create policy "admin delete images" on storage.objects
  for delete to authenticated using (bucket_id = 'landing-images');

-- خصوصية: الزائر يقرأ فقط الأعمدة اللازمة لعرض الصفحة
revoke select on public.landing_pages from anon;
grant select (slug, image_url, whatsapp, whatsapp_message, button_text,
              snap_pixel_id, tiktok_pixel_id, meta_pixel_id,
              btn_x, btn_y, btn_w, is_active)
  on public.landing_pages to anon;
