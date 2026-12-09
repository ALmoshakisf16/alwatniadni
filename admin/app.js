import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BUCKET = "landing-images";
const RESERVED = new Set(["admin", "page", "config", "index", "api", "assets"]);
const cfg = window.APP_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);

const views = { setup: $("#setup-view"), login: $("#login-view"), app: $("#app-view") };
function show(name) { for (const [k, el] of Object.entries(views)) el.hidden = k !== name; }

if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes("YOUR-PROJECT") || !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_ANON_KEY.includes("YOUR-")) {
  show("setup");
  throw new Error("Missing Supabase config");
}

const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
let pages = [];
let editing = null;      // page being edited, or null for create
let pickedFile = null;   // new image chosen in the form

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pageUrl = (slug) => `${location.origin}/${slug}`;
const randomSlug = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
const normPhone = (v) => String(v || "").replace(/\D/g, "").replace(/^00/, "");
const clean = (v) => (String(v ?? "").trim() || null);

let toastTimer;
function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("err", isErr);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

function fmtDate(iso) {
  try { return new Intl.DateTimeFormat("ar", { day: "numeric", month: "short" }).format(new Date(iso)); } catch { return ""; }
}

// ---------- auth ----------
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const btn = f.querySelector("button[type=submit]");
  $("#login-error").textContent = "";
  btn.disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
  btn.disabled = false;
  if (error) $("#login-error").textContent = "البريد أو كلمة المرور غير صحيحة";
});

$("#logout-btn").addEventListener("click", () => sb.auth.signOut());

sb.auth.onAuthStateChange((_evt, session) => {
  if (session) { show("app"); loadPages(); }
  else show("login");
});

// ---------- list ----------
async function loadPages() {
  $("#list").innerHTML = '<div class="skeleton"></div>'.repeat(4);
  const { data, error } = await sb.from("landing_pages").select("*").order("created_at", { ascending: false });
  if (error) { $("#list").innerHTML = ""; toast("تعذّر تحميل الصفحات: " + error.message, true); return; }
  pages = data;
  render();
}

function render() {
  const q = $("#search").value.trim().toLowerCase();
  const list = q ? pages.filter((p) => [p.name, p.slug, p.whatsapp].some((v) => String(v || "").toLowerCase().includes(q))) : pages;
  $("#count-label").textContent = `${pages.length} صفحة`;
  $("#empty").hidden = pages.length > 0;
  $("#list").innerHTML = list.map(cardHtml).join("") ||
    (pages.length ? '<p class="muted">لا توجد نتائج مطابقة.</p>' : "");
}

function cardHtml(p) {
  const chips = [
    p.snap_pixel_id && '<span class="chip snap"><i></i>Snap</span>',
    p.tiktok_pixel_id && '<span class="chip tiktok"><i></i>TikTok</span>',
    p.meta_pixel_id && '<span class="chip meta"><i></i>Meta</span>',
  ].filter(Boolean).join("") || '<span class="chip none">بدون بكسل</span>';
  const url = pageUrl(p.slug);
  return `
  <article class="card" data-id="${p.id}">
    <button class="card-thumb" type="button" data-action="edit" aria-label="تعديل ${esc(p.name)}">
      <img src="${esc(p.image_url)}" alt="" loading="lazy">
      ${p.is_active ? "" : '<span class="badge-off">موقوفة</span>'}
    </button>
    <div class="card-body">
      <div class="card-name" title="${esc(p.name)}">${esc(p.name)}</div>
      <div class="meta-row"><svg class="ic" aria-hidden="true"><use href="#i-wa"/></svg>+${esc(p.whatsapp)}</div>
      <div class="link-row">
        <a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\//, ""))}</a>
        <button class="icon-btn sm" type="button" data-action="copy" aria-label="نسخ الرابط" title="نسخ الرابط"><svg class="ic"><use href="#i-copy"/></svg></button>
      </div>
      <div class="chips">${chips}</div>
    </div>
    <div class="card-actions">
      <button class="icon-btn" type="button" data-action="edit" aria-label="تعديل" title="تعديل"><svg class="ic"><use href="#i-edit"/></svg></button>
      <button class="icon-btn" type="button" data-action="dup" aria-label="نسخ كصفحة جديدة" title="نسخ كصفحة جديدة"><svg class="ic"><use href="#i-dup"/></svg></button>
      <a class="icon-btn" href="${esc(url)}" target="_blank" rel="noopener" aria-label="فتح الصفحة" title="فتح الصفحة"><svg class="ic"><use href="#i-ext"/></svg></a>
      <span class="spacer"></span>
      <span class="updated">${fmtDate(p.updated_at)}</span>
      <button class="icon-btn danger" type="button" data-action="delete" aria-label="حذف" title="حذف"><svg class="ic"><use href="#i-trash"/></svg></button>
    </div>
  </article>`;
}

$("#search").addEventListener("input", render);
$("#new-btn").addEventListener("click", () => openForm(null));

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === "new") return openForm(null);
  const card = btn.closest(".card");
  const p = card && pages.find((x) => x.id === card.dataset.id);
  if (!p) return;
  if (action === "edit") openForm(p);
  if (action === "dup") openForm(p, true);
  if (action === "delete") confirmDelete(p);
  if (action === "copy") {
    try { await navigator.clipboard.writeText(pageUrl(p.slug)); toast("تم نسخ الرابط"); }
    catch { toast("تعذّر النسخ", true); }
  }
});

// ---------- form ----------
const dlg = $("#page-dialog");
const form = $("#page-form");
$("#slug-prefix").textContent = location.host + "/";

function setPreview(src) {
  const img = $("#image-preview");
  img.hidden = !src;
  $("#dz-empty").hidden = !!src;
  $("#change-image").hidden = !src;
  phone.classList.toggle("empty", !src);
  if (src) img.src = src; else img.removeAttribute("src");
}

function clearErrors() {
  form.querySelectorAll(".field-error").forEach((el) => (el.textContent = ""));
  form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  $("#form-error").textContent = "";
}

function fieldError(name, msg) {
  const el = form.querySelector(`.field-error[data-for="${name}"]`);
  if (el) el.textContent = msg;
  const input = form.elements[name];
  if (input) input.setAttribute("aria-invalid", "true");
}

// Fill every setting from a page. `asCopy` = creating a new page from it (template / duplicate).
function fillFrom(src, asCopy) {
  pickedFile = null;
  form.whatsapp.value = src.whatsapp || "";
  form.whatsapp_message.value = src.whatsapp_message || "";
  form.button_text.value = src.button_text || "";
  form.snap_pixel_id.value = src.snap_pixel_id || "";
  form.tiktok_pixel_id.value = src.tiktok_pixel_id || "";
  form.meta_pixel_id.value = src.meta_pixel_id || "";
  form.is_active.checked = src.is_active ?? true;
  form.btn_x.value = src.btn_x ?? 50;
  form.btn_y.value = src.btn_y ?? 90;
  form.btn_w.value = src.btn_w ?? 88;
  // a copy reuses the same image URL (no re-upload needed unless changed)
  form.dataset.dupImage = asCopy && src.image_url ? src.image_url : "";
  setPreview(src.image_url || null);
  updateCta();
}

function openForm(p, duplicate = false) {
  editing = p && !duplicate ? p : null;
  form.reset();
  clearErrors();
  $("#dialog-title").textContent = editing ? "تعديل الصفحة" : duplicate ? "نسخ صفحة" : "إنشاء صفحة";
  form.slug.value = editing ? p.slug : randomSlug();

  // Template picker: only when creating. Defaults to the most recent page.
  const tf = $("#template-field");
  const sel = $("#template-select");
  tf.hidden = !!editing || duplicate || pages.length === 0;
  if (!tf.hidden) {
    sel.innerHTML = '<option value="">صفحة فارغة</option>' +
      pages.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
    sel.value = pages[0].id;
  }

  const src = editing || (duplicate ? p : !tf.hidden ? pages[0] : {});
  form.name.value = editing ? p.name : duplicate ? `${p.name} (نسخة)` : "";
  fillFrom(src, !editing);
  dlg.showModal();
  setTimeout(() => form.name.focus(), 50);
}

$("#template-select").addEventListener("change", (e) => {
  const t = pages.find((x) => x.id === e.target.value);
  fillFrom(t || {}, true);
});

// ---------- button position preview ----------
const phone = $("#dropzone");
const cta = $("#cta-preview");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function updateCta() {
  const w = Number(form.btn_w.value);
  // keep the whole button inside the screen
  const x = clamp(Number(form.btn_x.value), w / 2, 100 - w / 2);
  const y = clamp(Number(form.btn_y.value), 5, 95);
  form.btn_x.value = Math.round(x * 10) / 10;
  form.btn_y.value = Math.round(y * 10) / 10;
  cta.style.left = x + "%";
  cta.style.top = y + "%";
  cta.style.width = w + "%";
  $("#cta-preview-text").textContent = form.button_text.value.trim() || "تواصل معنا";
  cta.setAttribute("aria-valuetext", `أفقي ${Math.round(x)}٪، عمودي ${Math.round(y)}٪`);
}

form.button_text.addEventListener("input", updateCta);
form.btn_w.addEventListener("input", updateCta);
document.querySelectorAll(".seg-btn").forEach((b) => b.addEventListener("click", () => {
  form.btn_x.value = 50;
  form.btn_y.value = b.dataset.pos;
  updateCta();
}));

let dragOff = null;
cta.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  cta.setPointerCapture(e.pointerId);
  const r = cta.getBoundingClientRect();
  dragOff = { dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) };
});
cta.addEventListener("pointermove", (e) => {
  if (!dragOff) return;
  const r = phone.getBoundingClientRect();
  form.btn_x.value = ((e.clientX - dragOff.dx - r.left) / r.width) * 100;
  form.btn_y.value = ((e.clientY - dragOff.dy - r.top) / r.height) * 100;
  updateCta();
});
["pointerup", "pointercancel"].forEach((t) => cta.addEventListener(t, () => (dragOff = null)));
cta.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 5 : 1;
  const moves = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] };
  const m = moves[e.key];
  if (!m) return;
  e.preventDefault();
  form.btn_x.value = Number(form.btn_x.value) + m[0];
  form.btn_y.value = Number(form.btn_y.value) + m[1];
  updateCta();
});

dlg.addEventListener("click", (e) => {
  if (e.target.closest("[data-close]") || e.target === dlg) dlg.close();
});

$("#change-image").addEventListener("click", () => $("#image-input").click());
$("#dz-empty").addEventListener("click", () => $("#image-input").click());
$("#image-input").addEventListener("change", (e) => { pick(e.target.files[0]); e.target.value = ""; });

const dz = $("#dropzone");
["dragenter", "dragover"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add("drag"); }));
["dragleave", "drop"].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove("drag"); }));
dz.addEventListener("drop", (e) => pick(e.dataTransfer.files[0]));

function pick(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) return fieldError("image", "الملف لازم يكون صورة");
  if (file.size > 15 * 1024 * 1024) return fieldError("image", "الصورة أكبر من 15MB");
  form.querySelector('.field-error[data-for="image"]').textContent = "";
  pickedFile = file;
  setPreview(URL.createObjectURL(file));
}

// Resize to max 1080px width and convert to WebP so pages load fast from ads.
async function optimize(file) {
  if (file.type === "image/gif") return { blob: file, ext: "gif", type: file.type };
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1080 / bmp.width);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/webp", 0.9));
    if (blob && blob.type === "image/webp" && blob.size < file.size) return { blob, ext: "webp", type: "image/webp" };
  } catch { /* fall through to original */ }
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  return { blob: file, ext, type: file.type };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors();

  const name = form.name.value.trim();
  const whatsapp = normPhone(form.whatsapp.value);
  const slug = form.slug.value.trim().toLowerCase();
  let ok = true;
  if (!name) { fieldError("name", "اكتب اسم للصفحة"); ok = false; }
  if (!/^[0-9]{8,15}$/.test(whatsapp)) { fieldError("whatsapp", "رقم غير صحيح — اكتبه مع رمز الدولة مثل 9665XXXXXXXX"); ok = false; }
  else if (/^0/.test(whatsapp)) { fieldError("whatsapp", "ابدأ برمز الدولة (مثلاً 966) وليس بصفر"); ok = false; }
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) { fieldError("slug", "أحرف إنجليزية صغيرة وأرقام و - فقط (3 أحرف على الأقل)"); ok = false; }
  else if (RESERVED.has(slug)) { fieldError("slug", "هذا الرابط محجوز، اختر غيره"); ok = false; }
  if (!pickedFile && !editing?.image_url && !form.dataset.dupImage) { fieldError("image", "اختر صورة للصفحة"); ok = false; }
  if (!ok) { form.querySelector("[aria-invalid]")?.focus(); return; }

  const saveBtn = $("#save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "جاري الحفظ…";

  try {
    const row = {
      name,
      slug,
      whatsapp,
      whatsapp_message: clean(form.whatsapp_message.value),
      button_text: clean(form.button_text.value) || "تواصل معنا",
      snap_pixel_id: clean(form.snap_pixel_id.value),
      tiktok_pixel_id: clean(form.tiktok_pixel_id.value),
      meta_pixel_id: clean(form.meta_pixel_id.value)?.replace(/\D/g, "") || null,
      is_active: form.is_active.checked,
      btn_x: Number(form.btn_x.value),
      btn_y: Number(form.btn_y.value),
      btn_w: Number(form.btn_w.value),
    };

    let oldPath = null;
    if (pickedFile) {
      const { blob, ext, type } = await optimize(pickedFile);
      const path = `${crypto.randomUUID()}.${ext}`;
      const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
      if (up.error) throw new Error("فشل رفع الصورة: " + up.error.message);
      row.image_path = path;
      row.image_url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      oldPath = editing?.image_path || null;
    } else if (!editing && form.dataset.dupImage) {
      row.image_url = form.dataset.dupImage;
      row.image_path = null; // shared with the original; never deleted from this copy
    }

    const res = editing
      ? await sb.from("landing_pages").update(row).eq("id", editing.id).select().single()
      : await sb.from("landing_pages").insert(row).select().single();

    if (res.error) {
      if (row.image_path) await sb.storage.from(BUCKET).remove([row.image_path]);
      if (res.error.code === "23505") { fieldError("slug", "هذا الرابط مستخدم في صفحة ثانية"); return; }
      throw new Error(res.error.message);
    }

    if (oldPath && !pages.some((p) => p.id !== editing.id && p.image_url === editing.image_url)) {
      await sb.storage.from(BUCKET).remove([oldPath]);
    }

    if (editing) pages = pages.map((p) => (p.id === editing.id ? res.data : p));
    else pages.unshift(res.data);
    render();
    dlg.close();
    toast(editing ? "تم حفظ التعديلات" : "تم إنشاء الصفحة");
    if (!editing) navigator.clipboard?.writeText(pageUrl(res.data.slug)).then(() => toast("تم إنشاء الصفحة ونسخ رابطها")).catch(() => {});
  } catch (err) {
    $("#form-error").textContent = err.message || "حدث خطأ، حاول مرة ثانية";
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "حفظ";
  }
});

// ---------- delete ----------
const cdlg = $("#confirm-dialog");
function confirmDelete(p) {
  $("#confirm-text").textContent = `سيتم حذف «${p.name}» ولن يعمل رابطها بعد الآن. لا يمكن التراجع.`;
  cdlg.returnValue = "";
  cdlg.showModal();
  cdlg.onclose = async () => {
    if (cdlg.returnValue !== "ok") return;
    const { error } = await sb.from("landing_pages").delete().eq("id", p.id);
    if (error) return toast("تعذّر الحذف: " + error.message, true);
    if (p.image_path && !pages.some((x) => x.id !== p.id && x.image_url === p.image_url)) {
      await sb.storage.from(BUCKET).remove([p.image_path]);
    }
    pages = pages.filter((x) => x.id !== p.id);
    render();
    toast("تم حذف الصفحة");
  };
}
