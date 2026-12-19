// Accessibility QA: axe-core (WCAG 2.x A/AA) on every route at desktop and mobile widths, plus a
// keyboard-only receipt journey. Run against the demo preview:  npm run preview  then  npm run qa:a11y
// Synthetic data only. Automated checking does not replace a screen-reader pass.
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:4173';
const ROUTES = [
  ['member', '/'],
  ['member', '/gestiones/a-val-libros'],
  ['member', '/trayectoria/sobre-ti'],
  ['member', '/trayectoria/cv'],
  ['member', '/trayectoria/reporte'],
  ['member', '/comunidad/convocatoria'],
  ['member', '/bienestar'],
  ['member', '/oportunidades'],
  ['member', '/oportunidades/op-feria'],
  ['member', '/trayectoria/educacion'],
  ['member', '/gestiones/a-val-notas2'],
  ['member', '/comunidad'],
  ['member', '/comunidad/reunion'],
  ['member', '/recursos'],
  ['member', '/motion'],
  ['member', '/ajustes'],
  ['staff', '/staff'],
  ['staff', '/staff/revision/a-ren-libros'],
  ['staff', '/staff/esperando'],
  ['staff', '/staff/solicitudes/req-libros'],
  ['staff', '/staff/solicitudes/nueva'],
  ['staff', '/staff/beneficios/asignaciones'],
  ['staff', '/staff/mentorias/mc-2027-1'],
  ['staff', '/staff/bienestar'],
  ['staff', '/staff/bienestar/terapeutas'],
  ['staff', '/staff/oportunidades/op-feria'],
  ['staff', '/staff/oportunidades/nueva'],
  ['staff', '/staff/beneficios/nueva'],
  ['staff', '/staff/recursos/r-libros'],
];

const results = [];
let failures = 0;
const check = (label, ok, detail = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

async function nav(page, p) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, p);
  await page.waitForSelector('h1');
  await page.waitForTimeout(900); // simulated latency + lazy route chunk
}

async function openDemo(page) {
  await page.goto(BASE + '/');
  await page.waitForSelector('h1');
  if (await page.getByRole('heading', { name: 'Entra a tu espacio' }).isVisible()) {
    await page.getByRole('button', { name: /Explorar la demo/ }).click();
  }
  await page.waitForSelector('main');
}

async function setRole(page, role) {
  const menu = page.locator('.menu-button');
  if (await menu.isVisible()) await menu.click();
  await page.locator('.view-switch label', { hasText: role === 'staff' ? 'Staff' : 'Miembro' }).click();
  await page.waitForTimeout(300);
}

async function audit(name, viewport) {
  const browser = await chromium.launch({ channel: process.env.QA_CHANNEL ?? 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', locale: 'es-PE' });
  const page = await ctx.newPage();
  await openDemo(page);
  let role = 'member';
  for (const [needs, route] of ROUTES) {
    if (needs !== role) {
      await setRole(page, needs);
      role = needs;
    }
    await nav(page, route);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const detail = r.violations
      .map((v) => `${v.id} (${v.impact}, ${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' ; ')}`)
      .join(' | ');
    check(`[${name}] axe ${route}`, r.violations.length === 0, detail);
  }
  await browser.close();
}

/** Receipt journey using only the keyboard after the page opens. */
async function keyboardJourney() {
  const browser = await chromium.launch({ channel: process.env.QA_CHANNEL ?? 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'es-PE' });
  const page = await ctx.newPage();
  await openDemo(page);
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return '';
      const text = (el.closest('label')?.textContent ?? el.textContent ?? '').trim().slice(0, 60);
      return `${el.tagName.toLowerCase()}|${el.getAttribute('id') ?? ''}|${text}`;
    });
  async function tabTo(re, max = 120) {
    for (let i = 0; i < max; i++) {
      await page.keyboard.press('Tab');
      if (re.test(await focused())) return true;
    }
    return false;
  }
  const L = (l) => `[keyboard] ${l}`;
  const step = async (label, re) => {
    const ok = await tabTo(re);
    check(L(label), ok, ok ? '' : `last focus: ${await focused()}`);
    return ok;
  };

  await page.evaluate(() => document.body.focus());
  await step('skip link is reachable first', /Saltar/);
  if (await step('reach the «Gestiones» group in the sidebar', /^button\|.*Gestiones/)) await page.keyboard.press('Enter');
  await step('reach «Subir comprobante de libros» in the sidebar', /^a\|.*Subir comprobante de libros/);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  await step('reach the synthetic sample selector', /^select\|sample-/);
  // The native <select> popup is the browser's own widget; choose the value directly, then continue by keyboard.
  await page.locator('select[id^=sample-]').first().selectOption({ index: 1 });
  await step('reach «Usar ejemplo»', /^button\|.*Usar ejemplo/);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  check(L('proposed fields appear'), (await page.locator('#f-total').inputValue().catch(() => '')) !== '');
  if (await step('reach the merchant field', /^input\|f-merchant/)) {
    await page.keyboard.press('End');
    await page.keyboard.type(' (corregido)');
  }
  if (await step('reach «Guardar borrador»', /^button\|.*Guardar borrador/)) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
  }
  if (await step('reach the review confirmation', /^input\|.*Los datos están correctos/)) await page.keyboard.press('Space');
  if (await step('reach «Enviar»', /^button\|.*Enviar/)) await page.keyboard.press('Enter');
  const ok = await page.getByText(/CMT-2026-\d{4}/).first().waitFor({ timeout: 4000 }).then(() => true).catch(() => false);
  check(L('submitted with a reference using only the keyboard'), ok);
  const live = await page.locator('[role="status"], [aria-live]').allTextContents();
  check(L('status announced in a live region'), live.some((t) => /Recib|envi|CMT-/i.test(t)), live.join(' / ').slice(0, 140));
  await browser.close();
}

await audit('desktop', { width: 1280, height: 900 });
await audit('mobile', { width: 390, height: 844 });
await keyboardJourney();
console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} checks passed`);
process.exit(failures ? 1 : 0);
