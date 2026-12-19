// Layout audit: screenshots every screen at several widths and reports overflow.
// Run against a local server:  npm run dev  then  QA_BASE=http://127.0.0.1:5173 npm run qa:layout
// Optional: ONLY=home,request  WIDTHS=390,1280. Screenshots go to qa-screenshots/layout/ (git-ignored).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:4173';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'qa-screenshots', 'layout');
mkdirSync(OUT, { recursive: true });
const WIDTHS = (process.env.WIDTHS ?? '320,390,768,1024,1440').split(',').map(Number);
const ONLY = process.env.ONLY?.split(',');

const go = async (page, to) => {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, to);
  await page.waitForSelector('main h1, main h2');
  await page.waitForTimeout(900);
};
const role = async (page, r) => {
  const menu = page.locator('.menu-button');
  if (await menu.isVisible()) await menu.click();
  const l = page.locator('.view-switch label', { hasText: r });
  if (await l.count()) await l.click();
  await page.waitForTimeout(200);
};

// name → how to reach the screen state
const SCREENS = {
  home: async (p) => go(p, '/'),
  menu: async (p) => {
    const m = p.locator('.menu-button');
    if (await m.isVisible()) await m.click();
    await p.waitForTimeout(300);
  },
  request: async (p) => {
    await go(p, '/gestiones/a-val-libros');
    await p.locator('select[id^=sample-]').first().selectOption({ index: 1 });
    await p.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    await p.waitForTimeout(900);
  },
  'request-error': async (p) => {
    await go(p, '/gestiones/a-val-libros');
    await p.locator('select[id^=sample-]').first().selectOption('sample-danado');
    await p.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    await p.waitForTimeout(900);
  },
  'request-response': async (p) => go(p, '/gestiones/a-val-taller'),
  'request-conditional': async (p) => go(p, '/gestiones/a-val-trib'),
  'request-done': async (p) => go(p, '/gestiones/a-val-notas'),
  trajectory: async (p) => go(p, '/trayectoria/sobre-ti'),
  'trajectory-exp': async (p) => go(p, '/trayectoria/experiencia'),
  'trajectory-report': async (p) => go(p, '/trayectoria/reporte'),
  'community-call': async (p) => go(p, '/comunidad/convocatoria'),
  wellbeing: async (p) => go(p, '/bienestar'),
  opportunities: async (p) => go(p, '/oportunidades'),
  opportunity: async (p) => go(p, '/oportunidades/op-feria'),
  'staff-therapists': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/bienestar/terapeutas');
  },
  'staff-opportunity': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/oportunidades/op-feria');
  },
  'staff-new-opportunity': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/oportunidades/nueva');
  },
  grades: async (p) => go(p, '/gestiones/a-val-notas2'),
  'staff-mentoring': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/mentorias/mc-2026-2');
  },
  'trajectory-cv': async (p) => {
    await go(p, '/trayectoria/cv');
    const b = p.getByRole('button', { name: 'Leer mi CV' }).first();
    if (await b.count()) {
      await b.click();
      await p.waitForTimeout(1200);
    }
  },
  community: async (p) => go(p, '/comunidad'),
  meeting: async (p) => {
    await go(p, '/comunidad/reunion');
    await p.waitForTimeout(600);
  },
  resources: async (p) => go(p, '/recursos'),
  resource: async (p) => {
    await go(p, '/recursos/r-libros');
  },
  motion: async (p) => go(p, '/motion'),
  settings: async (p) => go(p, '/ajustes'),
  notfound: async (p) => go(p, '/no-existe'),
  'staff-queue': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff');
  },
  'staff-review': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/revision/a-ren-libros');
  },
  'staff-requests': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/solicitudes/req-libros');
  },
  'staff-benefits': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/beneficios/asignaciones');
  },
  'staff-awaiting': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/esperando');
  },
  'staff-new-request': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/solicitudes/nueva');
  },
  'staff-resource-edit': async (p) => {
    await role(p, 'Staff');
    await go(p, '/staff/recursos/r-libros');
  },
};

/** Runs in the page: finds overflow problems. */
function detect() {
  const vw = document.documentElement.clientWidth;
  const out = [];
  const desc = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += `#${el.id}`;
    const c = [...el.classList].slice(0, 3).join('.');
    if (c) s += `.${c}`;
    const t = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return t ? `${s} «${t}»` : s;
  };
  const clipped = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true;
    }
    return false;
  };
  if (document.documentElement.scrollWidth > vw + 1) out.push(`PAGE scrolls horizontally: ${document.documentElement.scrollWidth}px > ${vw}px`);
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    if (el.closest('[aria-hidden="true"], .sr-only, svg')) continue;
    // Visually hidden (clip box) content is for screen readers only.
    let hidden = false;
    for (let p = el; p && !hidden; p = p.parentElement) hidden = getComputedStyle(p).clip !== 'auto';
    if (hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if ((r.right > vw + 1 || r.left < -1) && !clipped(el)) out.push(`OUTSIDE viewport (${Math.round(r.left)}→${Math.round(r.right)}): ${desc(el)}`);
    const ox = cs.overflowX;
    if (ox === 'visible' && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && el.children.length === 0)
      out.push(`TEXT spills ${el.scrollWidth - el.clientWidth}px: ${desc(el)}`);
  }
  return [...new Set(out)].slice(0, 25);
}

const browser = await chromium.launch({ channel: process.env.QA_CHANNEL ?? 'chrome' });
let problems = 0;
for (const [name, reach] of Object.entries(SCREENS)) {
  if (ONLY && !ONLY.includes(name)) continue;
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce', locale: 'es-PE' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/');
    await page.waitForSelector('main');
    try {
      await reach(page);
    } catch (e) {
      console.log(`ERR  ${name}@${w}: ${String(e.message).split('\n')[0]}`);
    }
    const found = await page.evaluate(detect);
    await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`), fullPage: true });
    if (found.length) {
      problems += found.length;
      console.log(`--- ${name}@${w}`);
      for (const f of found) console.log('   ' + f);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(problems ? `\n${problems} layout problems` : '\nNo overflow detected');
process.exit(problems ? 1 : 0);
