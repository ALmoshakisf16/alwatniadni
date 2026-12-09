-- تحديث: مكان وحجم زر التواصل (شغّله مرة وحدة في SQL Editor)
alter table public.landing_pages
  add column if not exists btn_x real not null default 50,   -- موضع أفقي % (وسط الزر)
  add column if not exists btn_y real not null default 90,   -- موضع عمودي % (وسط الزر)
  add column if not exists btn_w real not null default 88;   -- عرض الزر % من عرض الشاشة

notify pgrst, 'reload schema';

-- خصوصية: الزائر يقرأ فقط الأعمدة اللازمة لعرض الصفحة (ما يشوف اسم الصفحة الداخلي)
revoke select on public.landing_pages from anon;
grant select (slug, image_url, whatsapp, whatsapp_message, button_text,
              snap_pixel_id, tiktok_pixel_id, meta_pixel_id,
              btn_x, btn_y, btn_w, is_active)
  on public.landing_pages to anon;

notify pgrst, 'reload schema';
