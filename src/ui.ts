// The browser side of Lyaqati: it asks the API for the catalogue, builds a plan from the visitor's
// choices, saves it under a code and opens one exercise at a time. Typed, so the shape the API
// returns is checked where the page uses it.

// The plan shape the page reads. Declared here rather than imported: this file is a plain browser
// script, and a single import would make the compiler emit a module wrapper the page cannot run.
interface PlanItem { name: string; muscle: string | null; equipment: string; sets: number; reps: number; rest_seconds: number }
interface PlanSession { focus: string; focus_label: string; minutes: number; items: PlanItem[] }
interface Plan {
  goal: string;
  goal_label: string;
  level: string;
  days: number;
  weekly_minutes: number;
  weekly_calories: number;
  per_session_calories: number;
  sessions: PlanSession[];
}
interface Goal { id: string; label: string; sets: number; reps: number; rest: number }
interface EquipCount { equipment: string; n: number }
interface LevelCount { level: string; n: number }
interface Meta { exercises: number; muscles: number; plans: number; signups: number; goals: Goal[]; equipment: EquipCount[]; levels: LevelCount[] }
interface ExerciseDetail {
  name: string;
  level: string;
  equipment: string;
  muscles: string[];
  instructions: string[];
  same_muscle?: string[];
}
interface State {
  meta: Meta | null;
  goal: string;
  level: string;
  days: number;
  equipment: string[];
  perDay: number;
  bodyKg: number;
  plan: Plan | null;
  code: string;
  busy: boolean;
  error: string;
  signup: string;
}

const app = document.getElementById('app') as HTMLElement;
const API_BASE = location.hostname.endsWith('github.io') ? 'https://lyaqati.vercel.app' : '';
const MUSCLE_AR: Record<string, string> = { chest: 'صدر', lats: 'ظهر', 'middle back': 'منتصف الظهر', shoulders: 'أكتاف', triceps: 'ترايسبس', biceps: 'بايسبس', traps: 'ترابيس', forearms: 'ساعد', quadriceps: 'فخذ أمامي', hamstrings: 'فخذ خلفي', glutes: 'مؤخرة', calves: 'سمانة', abdominals: 'بطن', adductors: 'ضامة', abductors: 'مبعدة', neck: 'رقبة' };
const EQUIP_AR: Record<string, string> = { 'body only': 'وزن الجسم', dumbbell: 'دمبل', barbell: 'بار', machine: 'أجهزة', cable: 'كابل', kettlebells: 'كيتل بيل', bands: 'أستيك', 'e-z curl bar': 'بار متعرج', 'exercise ball': 'كرة', 'medicine ball': 'كرة طبية', 'foam roll': 'فوم رول', other: 'أخرى' };
const LEVEL_AR: Record<string, string> = { beginner: 'مبتدئ', intermediate: 'متوسط', expert: 'متقدم' };

const state: State = {
  meta: null,
  goal: 'muscle',
  level: 'beginner',
  days: 3,
  equipment: ['body only'],
  perDay: 6,
  bodyKg: 80,
  plan: null,
  code: '',
  busy: false,
  error: '',
  signup: ''
};

const nf = (n: number | string): string => Number(n).toLocaleString('en-US');

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(API_BASE + '/api/' + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'خطأ في الاتصال');
  return data as T;
}
function toast(msg: string): void {
  let el = document.querySelector('.toast') as (HTMLDivElement & { _t?: ReturnType<typeof setTimeout> }) | null;
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el!.classList.remove('show'), 2200);
}

function hero(): string {
  const m = state.meta;
  return `<section class="hero">
    <div class="hero-in">
      <div class="pill">تمرين مبني على أرقام</div>
      <h1>خطة تمرين أسبوعية<br>من ${m ? nf(m.exercises) : '876'} تمرين حقيقي</h1>
      <p>اختار هدفك وأيامك والأجهزة اللي عندك، والخوارزمية تبني لك أسبوع كامل: تمارين، مجموعات، تكرارات، راحة، ووقت الجلسة والسعرات المحسوبة.</p>
      <div class="stats">
        <div><b>${m ? nf(m.exercises) : '—'}</b><span>تمرين</span></div>
        <div><b>${m ? nf(m.muscles) : '—'}</b><span>مجموعة عضلية</span></div>
        <div><b>${m ? nf(m.plans) : '—'}</b><span>خطة اتبنت</span></div>
      </div>
      <a class="cta" href="#planner">ابني خطتي</a>
    </div>
  </section>`;
}

function planner(): string {
  const m = state.meta;
  return `<section class="card" id="planner">
    <div class="section-title"><h2>ابنِ خطتك</h2><span>30 ثانية</span></div>
    <label>الهدف</label>
    <div class="chips wrap">${(m ? m.goals : []).map(g => `<button class="chip ${state.goal === g.id ? 'active' : ''}" data-goal="${g.id}">${g.label}</button>`).join('')}</div>
    <div class="grid2">
      <div><label>المستوى</label><select id="level">${(m ? m.levels : []).map(l => `<option value="${l.level}" ${state.level === l.level ? 'selected' : ''}>${LEVEL_AR[l.level] || l.level} (${l.n})</option>`).join('')}</select></div>
      <div><label>أيام في الأسبوع</label><select id="days">${[2, 3, 4, 5, 6].map(d => `<option value="${d}" ${state.days === d ? 'selected' : ''}>${d} أيام</option>`).join('')}</select></div>
      <div><label>وزنك (كجم)</label><input id="kg" inputmode="numeric" value="${state.bodyKg}"></div>
      <div><label>تمارين في الجلسة</label><input id="perday" inputmode="numeric" value="${state.perDay}"></div>
    </div>
    <label style="margin-top:12px">الأجهزة المتاحة</label>
    <div class="chips wrap">${(m ? m.equipment : []).filter(e => e.equipment !== 'other' || true).map(e => `<button class="chip ${state.equipment.includes(e.equipment) ? 'active' : ''}" data-equip="${e.equipment}">${EQUIP_AR[e.equipment] || e.equipment}</button>`).join('')}</div>
    <button class="primary" id="build" ${state.busy ? 'disabled' : ''}>${state.busy ? 'جاري البناء…' : 'ابنِ الخطة'}</button>
    ${state.error ? `<div class="err">${state.error}</div>` : ''}
  </section>`;
}

function planView(): string {
  const p = state.plan;
  if (!p) return '';
  return `<section class="card">
    <div class="section-title"><h2>خطتك: ${p.goal_label}</h2><span>${p.days} أيام · ${LEVEL_AR[p.level]}</span></div>
    <div class="kpis">
      <div class="kpi"><span>وقت الأسبوع</span><b>${p.weekly_minutes} د</b></div>
      <div class="kpi"><span>سعرات الأسبوع</span><b>${nf(p.weekly_calories)}</b></div>
      <div class="kpi"><span>للجلسة</span><b>${p.per_session_calories} س</b></div>
      <div class="kpi"><span>الجلسة</span><b>~${p.sessions[0].minutes} د</b></div>
    </div>
    ${p.sessions.map((s, i) => `<div class="sess">
      <div class="sess-head"><b>يوم ${i + 1} · ${s.focus_label}</b><span>${s.minutes} دقيقة</span></div>
      ${s.items.map(it => `<div class="ex" data-ex="${encodeURIComponent(it.name)}">
        <div><b>${it.name}</b><small>${MUSCLE_AR[it.muscle || ''] || it.muscle || ''} · ${EQUIP_AR[it.equipment] || it.equipment}</small></div>
        <span class="sets">${it.sets} × ${it.reps}</span>
      </div>`).join('')}
    </div>`).join('')}
    <div class="saverow">
      <button class="primary" id="save">احفظ الخطة وشاركها</button>
      ${state.code ? `<div class="codebox">كود خطتك: <b>${state.code}</b><small>افتح <a href="?code=${state.code}">lyaqati?code=${state.code}</a></small></div>` : ''}
    </div>
  </section>`;
}

function waitlist(): string {
  return `<section class="card wait">
    <div class="section-title"><h2>عايز التطبيق نفسه؟</h2><span>${state.meta ? state.meta.signups : 0} مسجل</span></div>
    <p class="muted">سيب إيميلك ونبعتلك أول ما نسخة التطبيق تنزل. مفيش رسايل تانية.</p>
    <div class="coderow"><input id="email" placeholder="name@example.com" inputmode="email"><button class="mini" id="join">سجّل</button></div>
    ${state.signup ? `<div class="ok">${state.signup}</div>` : ''}
  </section>`;
}

function render(): void {
  app.innerHTML = hero() + `<main class="wrap">${planner()}${planView()}${waitlist()}
    <footer class="foot">
      <p>كل التمارين من <b>free-exercise-db</b> (github.com/yuhonas/free-exercise-db) — 876 تمرين بمستوى وأجهزة وعضلات وتعليمات، مفتوح المصدر. المجموعات والتكرارات والراحة بتتحسب من هدفك، ووقت الجلسة من مجموعات × (تكرارات + راحة) + 5 دقايق إحماء. السعرات بمعادلة MET من <b>Compendium of Physical Activities</b> (مقاومة 3.5، مقاومة عنيفة 6.0، كاليسثينكس 3.8) — تقدير مش قياس. الخطة بتتحفظ على السيرفر بكود.</p>
    </footer></main>`;
  bind();
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function bind(): void {
  document.querySelectorAll('[data-goal]').forEach(b => (b as HTMLElement).onclick = () => { state.goal = (b as HTMLElement).dataset.goal as string; render(); });
  document.querySelectorAll('[data-equip]').forEach(b => (b as HTMLElement).onclick = () => {
    const e = (b as HTMLElement).dataset.equip as string;
    const i = state.equipment.indexOf(e);
    if (i >= 0) state.equipment.splice(i, 1); else state.equipment.push(e);
    if (!state.equipment.length) state.equipment = ['body only'];
    render();
  });
  const build = document.getElementById('build');
  if (build) build.onclick = doBuild;
  const save = document.getElementById('save');
  if (save) save.onclick = doSave;
  document.querySelectorAll('[data-ex]').forEach(el => (el as HTMLElement).onclick = () => showExercise(decodeURIComponent((el as HTMLElement).dataset.ex as string)));
  const join = document.getElementById('join');
  if (join) join.onclick = doJoin;
}

async function doBuild(): Promise<void> {
  state.level = byId<HTMLSelectElement>('level').value;
  state.days = Number(byId<HTMLSelectElement>('days').value);
  state.bodyKg = Number(byId<HTMLInputElement>('kg').value);
  state.perDay = Number(byId<HTMLInputElement>('perday').value);
  if (!(state.bodyKg >= 35 && state.bodyKg <= 220)) { state.error = 'الوزن لازم يكون بين 35 و 220 كجم'; render(); return; }
  state.busy = true; state.error = ''; state.code = ''; render();
  try {
    const r = await api<{ plan: Plan; code: string }>('plans', { method: 'POST', body: JSON.stringify({
      goal: state.goal, level: state.level, days: state.days, equipment: state.equipment,
      per_day: state.perDay, body_kg: state.bodyKg, seed: 'lyaqati-' + Date.now()
    }) });
    state.plan = r.plan;
  } catch (e) { state.error = (e as Error).message; }
  state.busy = false; render();
  const el = document.querySelector('.kpis');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function doSave(): Promise<void> {
  try {
    const r = await api<{ plan: Plan; code: string }>('plans', { method: 'POST', body: JSON.stringify({
      goal: state.goal, level: state.level, days: state.days, equipment: state.equipment,
      per_day: state.perDay, body_kg: state.bodyKg, seed: 'saved-' + Date.now()
    }) });
    state.plan = r.plan; state.code = r.code; render();
    toast('الخطة اتحفظت');
  } catch (e) { toast((e as Error).message); }
}

async function doJoin(): Promise<void> {
  const email = byId<HTMLInputElement>('email').value.trim();
  try {
    const r = await api<{ saved: boolean; total: number }>('signups', { method: 'POST', body: JSON.stringify({ email, goal: state.goal }) });
    state.signup = r.saved ? 'تم التسجيل — رقمك ' + r.total : 'الإيميل ده مسجل عندنا بالفعل';
  } catch (e) { state.signup = (e as Error).message; }
  render();
}

async function showExercise(name: string): Promise<void> {
  const dlg = document.createElement('div');
  dlg.className = 'sheet';
  dlg.innerHTML = '<div class="sheet-inner"><div class="empty">جاري التحميل…</div></div>';
  document.body.appendChild(dlg);
  dlg.onclick = e => { if (e.target === dlg) dlg.remove(); };
  try {
    const r = await api<{ exercise: ExerciseDetail }>('exercise?name=' + encodeURIComponent(name));
    const e = r.exercise;
    dlg.innerHTML = `<div class="sheet-inner">
      <h3>${e.name}</h3>
      <p class="muted">${LEVEL_AR[e.level] || e.level} · ${EQUIP_AR[e.equipment] || e.equipment} · ${(e.muscles || []).map((m: string) => MUSCLE_AR[m] || m).join('، ')}</p>
      <ol class="steps">${(e.instructions || []).map((s: string) => `<li>${s}</li>`).join('')}</ol>
      ${e.same_muscle && e.same_muscle.length ? `<p class="muted">بدائل لنفس العضلة: ${e.same_muscle.join('، ')}</p>` : ''}
      <button class="mini" id="close">تمام</button>
    </div>`;
    (dlg.querySelector('#close') as HTMLElement).onclick = () => dlg.remove();
  } catch (e) { dlg.remove(); toast((e as Error).message); }
}

async function boot(): Promise<void> {
  try { state.meta = await api<Meta>('meta'); } catch (e) { app.innerHTML = '<div class="empty">تعذر التحميل: ' + (e as Error).message + '</div>'; return; }
  render();
  const code = new URLSearchParams(location.search).get('code');
  if (code) {
    try {
      const r = await api<{ plan: Plan; code: string }>('plans?code=' + encodeURIComponent(code));
      state.plan = r.plan; state.code = r.code;
      state.goal = r.plan.goal; state.level = r.plan.level; state.days = r.plan.days;
      render();
    } catch (e) { toast((e as Error).message); }
  }
}
boot();
