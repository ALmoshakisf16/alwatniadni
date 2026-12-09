# منصة صفحات الهبوط (واتساب) — Supabase + Vercel / Netlify

كل صفحة = صورة تصميمك تغطي الصفحة + زر "تواصل معنا" يفتح الواتساب، مع بكسل سناب / تيك توك / ميتا (اختياري).

- لوحة التحكم: `https://دومينك/admin`
- رابط الصفحة للإعلان: `https://دومينك/<الرابط>` مثل `https://دومينك/k7m2pq`

## 1) إعداد Supabase (مرة واحدة)
1. أنشئ مشروع على https://supabase.com
2. **SQL Editor** ← الصق محتوى `supabase/schema.sql` كاملاً ← Run.
3. **Authentication → Users → Add user**: أنشئ حسابك (بريد + كلمة مرور) وفعّل *Auto Confirm*.
4. **مهم للأمان:** Authentication → Sign In / Providers ← أطفئ **Allow new users to sign up** (عشان ما أحد غيرك يقدر يسجّل ويعدّل صفحاتك).
5. **Project Settings → API**: انسخ `Project URL` و `anon public key` وضعهم في `config.js`.

## 2) الرفع
**Vercel:** ارفع المجلد على GitHub ← New Project في Vercel ← اختر الريبو ← Deploy (بدون أي إعدادات بناء). ملف `vercel.json` موجود.

**Netlify:** اسحب المجلد كامل في https://app.netlify.com/drop أو اربطه بـ GitHub. ملف `netlify.toml` موجود.

بعدها اربط دومينك من إعدادات المنصة.

## 3) الاستخدام
- **إنشاء صفحة:** الاسم (لك فقط)، الصورة، رقم الواتساب بالصيغة الدولية `9665XXXXXXXX`، رسالة جاهزة ونص الزر (اختياري)، البكسلات (اختياري).
- الرابط ينولّد تلقائياً وتقدر تغيّره، وينتسخ لك بعد الحفظ.
- من كل بطاقة: تعديل، نسخ كصفحة جديدة، فتح، حذف، نسخ الرابط. وتقدر توقف الصفحة مؤقتاً بدون حذف.
- الصور تتصغّر تلقائياً لعرض 1080px وتتحول WebP عشان الصفحة تفتح بسرعة من الإعلان.

## الأحداث اللي تنرسل للبكسلات
| | عند فتح الصفحة | عند الضغط على زر الواتساب |
|---|---|---|
| Snap | `PAGE_VIEW` | `SIGN_UP` |
| TikTok | `page()` | `Contact` |
| Meta | `PageView` | `Contact` |

لتغيير حدث سناب (مثلاً `PURCHASE` أو `ADD_CART`) عدّل السطر `snaptr("track", "SIGN_UP")` في `page.html`.

## معاينة محلية
```
node dev-server.mjs
```
ثم افتح http://localhost:5173/admin

## الموقع المرفوع
- الموقع: https://wa-landing-8169.netlify.app
- لوحة التحكم: https://wa-landing-8169.netlify.app/admin
- لإعادة الرفع بعد أي تعديل (من مجلد المشروع):
```
npx.cmd netlify-cli deploy --prod --dir . --no-build
```
