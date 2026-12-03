// Connected-mode journey against the LOCAL Supabase stack only (never the hosted project).
// Prereqs: `supabase start`, `supabase db reset`, then a build pointed at the local API:
//   VITE_SUPABASE_URL=http://127.0.0.1:55421 VITE_SUPABASE_PUBLISHABLE_KEY=<local publishable key> npx vite build --outDir dist-local
//   npx vite preview --outDir dist-local --host 127.0.0.1 --port 4176 --strictPort
//   QA_BASE=http://127.0.0.1:4176 node qa/remote.mjs
// Accounts use the reserved example.test domain; the local stack sends no real email.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:4176';
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error('remote QA runs only against a local preview');
const DB_CONTAINER = process.env.QA_DB_CONTAINER ?? 'supabase_db_cometa-hub';
const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = (f) => path.join(here, 'fixtures', f);
const SHOTS = path.join(here, '..', 'qa-screenshots');
mkdirSync(SHOTS, { recursive: true });

const PASSWORD = 'prueba-local-123';
const VAL = 'valeria.qa@example.test';
const CAR = 'carmen.qa@example.test';

let failures = 0;
const results = [];
const check = (label, ok, detail = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};
const sql = (q) => execFileSync('docker', ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-At', '-c', q], { encoding: 'utf8' }).trim();
const visible = (page, text, timeout = 8000) =>
  page.getByText(text, { exact: false }).first().waitFor({ state: 'visible', timeout }).then(() => true).catch(() => false);

async function signUpOrIn(page, email) {
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  const outcome = await Promise.race([
    page.waitForSelector('text=Tu cuenta aún no está vinculada', { timeout: 8000 }).then(() => 'unlinked'),
    page.waitForSelector('text=Lo siguiente', { timeout: 8000 }).then(() => 'home'),
    page.waitForSelector('text=Cola de revisión', { timeout: 8000 }).then(() => 'staff'),
    page.waitForSelector('text=Ya existe una cuenta', { timeout: 8000 }).then(() => 'exists'),
  ]).catch(() => 'timeout');
  if (outcome === 'exists') {
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    return 'signed-in';
  }
  return outcome;
}

const browser = await chromium.launch({ channel: process.env.QA_CHANNEL ?? 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-PE' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) => page.screenshot({ path: path.join(SHOTS, `remote-${n}.png`), fullPage: true });

try {
  // ---------------- unlinked account sees nothing
  await page.goto(BASE + '/');
  check('sign-in screen first', await visible(page, 'Entra a tu espacio'));
  const first = await signUpOrIn(page, VAL);
  check('new account lands on "not linked" screen', first === 'unlinked', first);
  await shot('01-unlinked');
  const leaked = await page.evaluate(() => document.body.innerText.includes('Comprobantes de libros'));
  check('unlinked account sees no request data', !leaked);

  // ---------------- admin links the account; member journey
  check('admin links account (SQL)', sql(`select public.admin_link_user('${VAL}', 'p-valeria', false)`) === 'linked');
  await page.getByRole('button', { name: 'Volver a comprobar' }).click();
  check('linked member sees her space', await visible(page, 'Lo siguiente'));
  check('connected banner shown', await visible(page, 'Piloto conectado'));
  check('member has no staff switch', (await page.locator('.role-switch').count()) === 0);
  await shot('02-home');

  await page.goto(BASE + '/staff');
  check('staff route blocked for member', await visible(page, 'Esta sección es solo para el equipo'));

  await page.goto(BASE + '/gestiones/a-val-libros');
  await page.waitForSelector('input[type=file]');
  await page.locator('input[type=file]').first().setInputFiles(FIX('sintetico-valido.png'));
  await page.waitForSelector('text=Simulación: no leímos tu archivo');
  check('upload copy says private upload on save/submit', await visible(page, 'se sube a un espacio privado'));
  await page.locator('#f-merchant').fill('Librería QA (ficticia)');
  await page.locator('#f-purchaseDate').fill('2026-11-20');
  await page.locator('#f-total').fill('25.50');
  await page.locator('#f-currency').selectOption('USD');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  check('draft saved on server', await visible(page, 'Borrador guardado'));
  check('draft upload stored in own folder', Number(sql("select count(*) from storage.objects where bucket_id='evidence' and name like 'p-valeria/a-val-libros/%'")) === 1);
  await page.getByLabel('Revisé el archivo y los datos').check();
  await page.getByRole('button', { name: 'Enviar', exact: true }).dblclick();
  check('submission confirmed', await visible(page, 'Recibimos tu envío'));
  const ref = (await page.locator('.confirm-ref').innerText()).replace('Referencia', '').trim();
  check('server reference shown', /^CMT-\d{4}-1\d{3}$/.test(ref), ref);
  check('one revision on server despite double click', sql("select count(*) from submission_revisions r join submissions s on s.id=r.submission_id where s.assignment_id='a-val-libros'") === '1');
  check('no duplicate upload', Number(sql("select count(*) from storage.objects where bucket_id='evidence' and name like 'p-valeria/a-val-libros/%'")) === 1);
  await shot('03-submitted');

  await page.reload();
  check('submission survives reload', await visible(page, 'Envíos (1)'));

  await page.goto(BASE + '/trayectoria');
  await page.getByRole('button', { name: 'Agregar experiencia' }).click();
  await page.locator('#exp-title').fill('Experiencia QA (sintética)');
  await page.locator('#exp-org').fill('Organización ficticia');
  await page.locator('#exp-start').fill('2026-10');
  await page.getByRole('button', { name: 'Guardar experiencia' }).click();
  await visible(page, 'Experiencia QA (sintética)');
  check('profile change persisted', sql("select count(*) from profiles where person_id='p-valeria' and experiences::text like '%Experiencia QA%'") === '1');

  // ---------------- staff review with signed preview
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  check('sign out returns to sign-in', await visible(page, 'Entra a tu espacio'));
  const keys = await page.evaluate(() => Object.keys(localStorage));
  check('no app data in browser storage after sign-out', !keys.some((k) => k.includes('synthetic-state')), keys.join(','));

  sql(`select public.admin_link_user('${CAR}', 'p-carmen', true)`); // pending link, consumed on sign-up
  const staffIn = await signUpOrIn(page, CAR);
  check('pre-invited staff is linked on sign-up and lands in the staff workspace', staffIn === 'staff', staffIn);
  await page.goto(BASE + '/');
  check('staff-only account is kept in the staff workspace', await visible(page, 'Cola de revisión'));
  await page.locator('tr', { hasText: 'Valeria' }).getByRole('link', { name: 'Revisar' }).first().click();
  await page.waitForSelector('text=Decisión');
  const img = page.locator('.preview img').first();
  await img.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  const src = (await img.getAttribute('src').catch(() => null)) ?? '';
  check('staff preview uses a signed URL', src.includes('/storage/v1/object/sign/evidence/'), src.slice(0, 80));
  const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 0).catch(() => false);
  check('signed preview loads', loaded);
  await page.locator('#msg').fill('Revisa el total, por favor.');
  await page.getByRole('button', { name: 'Pedir un cambio' }).click();
  await page.waitForURL('**/staff');
  check('review stored with history', sql("select state from request_assignments where id='a-val-libros'") === 'changes_requested');
  await shot('04-staff');
} catch (e) {
  check('remote journey', false, String(e.message).split('\n')[0]);
  await shot('FAIL').catch(() => {});
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} passed`);
process.exit(failures ? 1 : 0);
