// Browser QA for the four journeys. Run against a local preview:  npm run preview  then  npm run qa
// Uses only synthetic fixtures in qa/fixtures. Screenshots go to qa-screenshots/ (git-ignored).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = process.env.QA_BASE ?? 'http://127.0.0.1:4173';
const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = (f) => path.join(here, 'fixtures', f);
const SHOTS = path.join(here, '..', 'qa-screenshots');
mkdirSync(SHOTS, { recursive: true });

const results = [];
let failures = 0;
function check(label, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}
async function soft(label, fn) {
  try {
    await fn();
  } catch (e) {
    check(label, false, String(e.message).split('\n')[0]);
    await currentShot?.(`FAIL-${label.replace(/[^a-z0-9]+/gi, '-')}`).catch(() => {});
  }
}
let currentShot;

/** Client-side navigation keeps the in-memory synthetic state (a reload would reset it). */
async function nav(page, p) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, p);
  await page.waitForTimeout(150);
}
/** Waits briefly (simulated latency) for text to appear. */
const visible = (page, text, timeout = 3000) =>
  page
    .getByText(text, { exact: false })
    .first()
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);
const waitVisible = (loc, timeout = 3000) => loc.waitFor({ state: 'visible', timeout }).then(() => true).catch(() => false);

async function setRole(page, role) {
  await page.locator('.role-switch label', { hasText: role }).click();
  await page.waitForTimeout(150);
}

async function run(name, viewport, reducedMotion) {
  const browser = await chromium.launch({ channel: process.env.QA_CHANNEL ?? 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport, reducedMotion, locale: 'es-PE' });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`${m.text()} ${m.location()?.url ?? ''}`));
  page.on('response', (r) => r.status() >= 400 && consoleErrors.push(`HTTP ${r.status()} ${r.url()}`));
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, `${name}-${n}.png`), fullPage: true });
  currentShot = shot;
  const P = (l) => `[${name}] ${l}`;

  await page.goto(BASE + '/');
  await page.waitForSelector('h1');
  await page.evaluate(() => document.fonts.ready);
  // When Supabase is configured the app opens on the sign-in screen; QA explores the synthetic demo.
  if (await page.getByRole('heading', { name: 'Entra a tu espacio' }).isVisible()) {
    check(P('sign-in screen offers password, magic link and demo'),
      (await page.getByLabel('Correo').isVisible()) && (await page.getByRole('button', { name: 'Enviarme un enlace' }).isVisible()) && (await page.getByRole('button', { name: 'Explorar la demo' }).isVisible()));
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    check(P('sign-in validates before calling the server'), await visible(page, 'Escribe un correo válido'));
    if (viewport.width < 500) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(P('no horizontal overflow on sign-in'), overflow <= 1, `overflow=${overflow}px`);
    }
    await shot('00-sign-in');
    await page.getByRole('button', { name: 'Explorar la demo' }).click();
    await page.waitForSelector('text=Lo siguiente');
  }
  check(P('Mi espacio renders greeting and next action'), (await visible(page, 'Lo siguiente')) && (await visible(page, 'Hola')));
  check(P('motion mode attribute'), (await page.evaluate(() => document.documentElement.dataset.motion)) === (reducedMotion === 'reduce' ? 'reduced' : 'expressive'));
  if (viewport.width < 500) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(P('no horizontal overflow on home'), overflow <= 1, `overflow=${overflow}px`);
  }
  await shot('01-home');

  // Keyboard: skip link first, visible focus ring.
  await page.keyboard.press('Tab');
  const firstFocus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  check(P('first Tab reaches skip link'), firstFocus === 'Saltar al contenido', firstFocus);
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check(P('visible focus outline'), outline !== 'none', outline);

  // ---------------- Journey 1: receipt request
  await soft(P('journey 1'), async () => {
    await page.getByRole('link', { name: 'Comprobantes de libros · 2026-27' }).first().click();
    await page.waitForSelector('text=Lee antes');
    await page.getByRole('link', { name: 'Cómo presentar comprobantes de libros' }).click();
    check(P('J1 policy opens in context'), await visible(page, 'Aprobar un comprobante no significa'));
    await page.getByRole('link', { name: /Volver a «Comprobantes/ }).click();
    await page.waitForSelector('input[type=file]');

    const file = page.locator('input[type=file]').first();
    await file.setInputFiles(FIX('sintetico-foto.heic'));
    check(P('J1 unsupported HEIC explained'), await visible(page, 'HEIC aún no se aceptan'));
    await file.setInputFiles(FIX('sintetico-falso.png'));
    check(P('J1 mismatched PNG flagged unreadable'), await visible(page, 'su contenido no lo parece'));
    await file.setInputFiles(FIX('sintetico-vacio.pdf'));
    check(P('J1 empty file explained'), await visible(page, 'El archivo está vacío'));
    await file.setInputFiles(FIX('sintetico-valido.png'));
    await page.waitForSelector('text=Simulación: no leímos tu archivo');
    check(P('J1 local file not claimed as read'), true);
    check(P('J1 local image preview shown'), await page.locator('.preview img').first().isVisible());
    await shot('02-local-file');

    await page.locator('select[id^=sample-]').first().selectOption('sample-libreria');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    check(P('J1 simulated proposal filled'), (await page.locator('#f-merchant').inputValue()) === 'Librería Campus Norte');
    check(P('J1 Simulación label visible'), await visible(page, 'Datos propuestos por simulación'));
    await page.locator('#f-purchaseDate').fill('2026-11-19');
    check(P('J1 edit preserves proposed value'), await visible(page, 'Cambiaste el valor propuesto'));
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await page.waitForSelector('text=Borrador guardado');
    check(P('J1 draft saved'), true);
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    check(P('J1 submit blocked until reviewed'), await page.getByText('Confirma que revisaste').isVisible());
    await page.getByLabel('Revisé el archivo y los datos').check();
    await shot('03-review-fields');
    await page.getByRole('button', { name: 'Enviar', exact: true }).dblclick(); // double activation
    await page.waitForSelector('text=Recibimos tu envío');
    const ref1 = (await page.locator('.confirm-ref').innerText()).replace('Referencia', '').trim();
    check(P('J1 reference shown'), /CMT-2026-\d{4}/.test(ref1), ref1);
    check(P('J1 status shown'), await visible(page, 'Enviado, en espera de revisión'));
    check(P('J1 double click produced one revision'), await visible(page, 'Envíos (1)'));
    await shot('04-submitted');

    await setRole(page, 'Staff');
    await page.locator('tr', { hasText: 'Valeria' }).getByRole('link', { name: 'Revisar' }).click();
    await page.waitForSelector('text=Decisión');
    check(P('staff nav keeps «Revisión» active on the review detail'),
      (await page.locator('nav[aria-label="Principal"] a', { hasText: 'Revisión' }).getAttribute('aria-current')) === 'page');
    await page.locator('#msg').fill('La fecha del recibo no coincide con la que escribiste. ¿Puedes revisarla?');
    await page.getByLabel('Nota sobre Fecha').fill('Revisa la fecha impresa');
    await page.getByLabel('Ver cómo lo recibirá la persona').check();
    check(P('J1 staff previews member-facing correction'), await visible(page, 'Así lo verá Valeria'));
    await shot('05-staff-review');
    await page.getByRole('button', { name: 'Pedir un cambio' }).click();
    await page.waitForURL('**/staff');

    await setRole(page, 'Miembro');
    await nav(page, '/gestiones/a-val-libros');
    check(P('J1 member sees correction'), await visible(page, 'Te pidieron un cambio'));
    check(P('J1 values prefilled from previous revision'), (await page.locator('#f-merchant').inputValue()) === 'Librería Campus Norte');
    await page.locator('#f-purchaseDate').fill('2026-11-18');
    await page.getByLabel('Revisé el archivo y los datos').check();
    await page.getByRole('button', { name: 'Reenviar con el cambio' }).click();
    await page.waitForSelector('text=Recibimos tu envío');
    check(P('J1 resubmission keeps both revisions'), await visible(page, 'Envíos (2)'));
    check(P('J1 history shows correction'), await visible(page, 'Pidieron un cambio'));
    await shot('06-resubmitted');
  });

  // ---------------- Journey 2: trajectory
  await soft(P('journey 2'), async () => {
    await nav(page, '/trayectoria');
    await page.getByRole('button', { name: 'Agregar experiencia' }).click();
    await page.locator('#exp-title').fill('Proyecto de visualización (sintético)');
    await page.locator('#exp-org').fill('Curso de datos (ficticio)');
    await page.getByRole('button', { name: 'Guardar experiencia' }).click();
    check(P('J2 missing start date not invented'), await visible(page, 'Indica el mes de inicio'));
    await page.locator('#exp-start').fill('2026-10');
    await page.getByRole('button', { name: 'Guardar experiencia' }).click();
    check(P('J2 experience added'), await visible(page, 'Proyecto de visualización (sintético)'));
    await page.getByRole('button', { name: 'Simular extracción de CV de ejemplo' }).click();
    await page.waitForSelector('text=Quedan 4 cambios');
    await shot('07-cv-proposals');
    const card = (t) => page.locator('li.card', { hasText: t });
    await card('Tutora de matemáticas').getByRole('button', { name: 'Aceptar' }).click();
    await card('título').getByRole('button', { name: /Rechazar/ }).click();
    await page.waitForTimeout(200);
    const titles = await page.locator('section[aria-labelledby=exp] li.card-flat strong').allInnerTexts();
    check(P('J2 rejected change preserves original'), titles.includes('Asistente de investigación') && !titles.some((t) => t.includes('economía del desarrollo')), titles.join(' | '));
    await card('Voluntaria').getByRole('button', { name: 'Aceptar' }).click();
    check(P('J2 accepting dateless proposal blocked'), await visible(page, 'Falta la fecha de inicio'));
    await card('Voluntaria').locator('input[type=month]').fill('2025-03');
    await card('Voluntaria').getByRole('button', { name: 'Aceptar' }).click();
    await card('Bio').getByRole('button', { name: /Rechazar/ }).click();
    check(P('J2 all decided'), await visible(page, 'Decidiste todos los cambios'));
    await page.getByRole('button', { name: 'Confirmar foto 2026-2' }).click();
    await page.waitForSelector('text=Confirmada el');
    check(P('J2 dated snapshot confirmed'), await visible(page, 'Reporte 2026-2'));
    await shot('08-snapshot');
  });

  // ---------------- Journey 3: mentor + meeting
  await soft(P('journey 3'), async () => {
    await nav(page, '/comunidad');
    await page.getByRole('button', { name: 'Prácticas', exact: true }).click();
    check(P('J3 topic filter shows Lucía'), await page.locator('.mentor-card', { hasText: 'Lucía' }).isVisible());
    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    const mateo = page.locator('.mentor-card', { hasText: 'Mateo' });
    check(P('J3 capacity-full mentor cannot be requested'), (await waitVisible(mateo.getByText('Cupo completo por ahora'))) && (await mateo.getByRole('button', { name: 'Pedir ayuda' }).isDisabled()));
    const lucia = page.locator('.mentor-card', { hasText: 'Lucía' });
    await lucia.getByRole('button', { name: 'Pedir ayuda' }).click();
    await lucia.locator('textarea').fill('Quiero preparar mi primera entrevista técnica.');
    await shot('09-mentor-request');
    await lucia.getByRole('button', { name: 'Enviar y buscar horario' }).click();
    await page.waitForURL('**/comunidad/reunion**');
    await page.waitForSelector('.slot');
    const firstSlot = await page.locator('.slot').first().innerText();
    check(P('J3 slots show both named zones'), firstSlot.includes('Nueva York') && firstSlot.includes('Madrid'), firstSlot.replace(/\n/g, ' '));
    check(P('J3 partial coverage disclosed'), await visible(page, 'Disponibilidad parcial'));
    await page.locator('.slot').first().click();
    await shot('10-slots');
    await page.getByRole('button', { name: 'Enviar propuesta (simulada)' }).click();
    await page.waitForSelector('text=Propuesta creada');
    check(P('J3 proposal, not booking'), await visible(page, 'No creamos eventos'));
    await page.getByRole('link', { name: 'Ver mis solicitudes' }).click();
    await page.getByRole('button', { name: /simular respuesta de Lucía/ }).click();
    check(P('J3 accepted state'), await page.locator('li', { hasText: 'Lucía · Prácticas' }).getByText('Aceptada').isVisible());

    // Declined (Ana)
    await page.locator('#q').fill('ensayo');
    const ana = page.locator('.mentor-card', { hasText: 'Ana' });
    await ana.getByRole('button', { name: 'Pedir ayuda' }).click();
    await ana.locator('textarea').fill('Revisar mi ensayo de posgrado.');
    await ana.getByRole('button', { name: 'Enviar y buscar horario' }).click();
    await page.waitForSelector('.slot');
    check(P('J3 manual availability used for Ana'), await visible(page, 'Usa disponibilidad manual'));
    await nav(page, '/comunidad');
    await page.getByRole('button', { name: /simular respuesta de Ana/ }).click();
    check(P('J3 declined state'), await page.locator('li', { hasText: 'Ana · ' }).getByText('No pudo esta vez').isVisible());

    // No common time (Sofía, Tokyo)
    await page.locator('#q').fill('Asia');
    const sofia = page.locator('.mentor-card', { hasText: 'Sofía' });
    await sofia.getByRole('button', { name: 'Pedir ayuda' }).click();
    await sofia.locator('textarea').fill('Comparar becas en Japón.');
    await sofia.getByRole('button', { name: 'Enviar y buscar horario' }).click();
    await page.waitForSelector('text=No encontramos un horario común');
    check(P('J3 no-common-time with suggestions'), await visible(page, 'Amplía el rango'));
    await shot('11-no-common-time');

    // Missing consent → simulated consent (Diego, disconnected calendar + manual availability)
    await page.getByLabel(/Sofía/).uncheck();
    await page.getByLabel(/Diego/).check();
    check(P('J3 missing consent blocks search'), await visible(page, 'Falta consentimiento'));
    await page.getByRole('button', { name: /simular que Diego acepta/ }).click();
    await page.waitForSelector('.slot');
    check(P('J3 disconnected source treated as unknown'), await visible(page, 'desconectado: lo tratamos como desconocido'));
  });

  // ---------------- Journey 4: resource maintenance
  await soft(P('journey 4'), async () => {
    await setRole(page, 'Staff');
    await page.getByRole('link', { name: 'Recursos' }).first().click();
    await page.locator('tr', { hasText: 'Cómo presentar comprobantes de libros' }).getByRole('link', { name: 'Editar' }).click();
    await page.locator('#rb').fill(
      'Texto de ejemplo (no es política oficial).\n\n1. Sube un comprobante por compra.\n2. Si un recibo incluye compras de otra categoría, marca solo las líneas de libros: recibos mixtos se aceptan con nota.\n3. Aprobar un comprobante no significa que se registró un pago.',
    );
    await page.locator('#rr').fill('2027-04-01');
    await page.getByRole('button', { name: 'Publicar versión' }).click();
    check(P('J4 publish requires change note'), await visible(page, 'Escribe una nota de cambio'));
    await page.locator('#rn').fill('Aclara recibos mixtos');
    await page.getByRole('button', { name: 'Publicar versión' }).click();
    await page.waitForSelector('text=Publicada la versión 2');
    check(P('J4 version 2 published, v1 kept'), (await page.locator('.timeline li').count()) === 2);
    await page.getByRole('combobox', { name: 'Solicitud', exact: true }).selectOption({ label: 'Taller de entrevistas · ¿asistirás?' });
    await page.getByRole('button', { name: 'Vincular' }).click();
    check(P('J4 attached to request'), await visible(page, 'Vinculado a «Taller de entrevistas'));
    await shot('12-resource-editor');

    // Benefit category as data
    await nav(page, '/staff/beneficios');
    await page.locator('#bcode').fill('CONGRESO');
    await page.locator('#blabel').fill('Congresos académicos');
    await page.locator('#bpurpose').fill('Reembolso de inscripción a congresos (sintético).');
    await page.getByRole('button', { name: 'Crear categoría' }).click();
    check(P('new benefit category without code change'), await visible(page, 'creada como datos'));
    check(P('currencies listed separately'), (await visible(page, 'CLP')) && (await visible(page, 'USD')));
    await shot('13-benefits');

    await setRole(page, 'Miembro');
    await nav(page, '/recursos');
    await page.locator('#rq').fill('recibos mixtos');
    check(P('J4 member finds new version by search'), await page.locator('.card-link', { hasText: 'Cómo presentar comprobantes de libros' }).isVisible());
    await nav(page, '/gestiones/a-val-taller');
    check(P('J4 resource visible from the request'), await page.locator('aside').getByRole('link', { name: 'Cómo presentar comprobantes de libros' }).isVisible());
    check(P('J4 request shows version 2'), await visible(page, 'Versión 2'));
    // Response-required / attendance optional
    await page.getByLabel('No asistiré esta vez').check();
    await page.getByRole('button', { name: 'Enviar respuesta' }).click();
    await page.waitForSelector('text=Recibimos tu envío');
    check(P('optional attendance: "no" completes response'), await visible(page, 'Completado'));
  });

  // Conditional request: link does not complete; N/A with basis.
  await soft(P('conditional'), async () => {
    await nav(page, '/gestiones/a-val-trib');
    await page.getByLabel('No cambió: no aplica para mí').check();
    await page.getByRole('button', { name: 'Confirmar que no aplica' }).click();
    await page.waitForSelector('text=Marcaste que no aplica');
    check(P('not applicable is distinct state'), await visible(page, 'No aplica'));
  });

  // Empty / error states
  await soft(P('empty states'), async () => {
    await nav(page, '/recursos');
    await page.locator('#rq').fill('zzzz');
    check(P('resources empty state'), await visible(page, 'Sin resultados'));
    await nav(page, '/no-existe');
    check(P('404 state'), await visible(page, 'Esta página no existe'));
  });

  // Simulated lost response + idempotent retry (fresh state)
  await soft(P('network failure'), async () => {
    await page.goto(BASE + '/ajustes');
    await page.getByLabel('Simular que se pierde la respuesta').check();
    await nav(page, '/gestiones/a-val-libros');
    await page.locator('select[id^=sample-]').first().selectOption('sample-libreria');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    await page.getByLabel('Revisé el archivo y los datos').check();
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await page.waitForSelector('text=No sabemos si tu envío llegó');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await page.waitForSelector('text=Ya teníamos tu envío');
    check(P('retry after lost response is idempotent'), await visible(page, 'Envíos (1)'));
    await page.goto(BASE + '/ajustes');
    await page.getByLabel('Simular que se pierde la respuesta').uncheck();
  });

  // Unreadable sample + manual path
  await soft(P('unreadable sample'), async () => {
    await page.goto(BASE + '/gestiones/a-val-libros');
    await page.locator('select[id^=sample-]').first().selectOption('sample-danado');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    check(P('damaged file has manual path'), await visible(page, 'ingresa los datos a mano'));
    await page.locator('select[id^=sample-]').first().selectOption('sample-sin-total');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    check(P('missing total not invented'), (await page.locator('#f-total').inputValue()) === '' && (await visible(page, 'no lo inventamos')));
  });

  // Staff exonerate (waive) an open assignment with a reason; history is kept
  await soft(P('waive open assignment'), async () => {
    await setRole(page, 'Staff');
    await nav(page, '/staff/solicitudes');
    const row = page.locator('section[aria-labelledby="open-assignments"] tr', { hasText: 'Diego' }).first();
    await row.getByRole('button', { name: /Exonerar a Diego/ }).click();
    await row.getByRole('button', { name: 'Confirmar exoneración' }).click();
    check(P('waive without reason is refused'), await visible(page, 'Indica el motivo'));
    await row.getByLabel(/Motivo/).fill('Actualización recibida por otro canal (sintético).');
    await row.getByRole('button', { name: 'Confirmar exoneración' }).click();
    check(P('waived assignment leaves the open list'),
      await page.locator('section[aria-labelledby="open-assignments"] tr', { hasText: 'Diego' }).waitFor({ state: 'detached', timeout: 3000 }).then(() => true).catch(() => false));
    check(P('waive is announced'), await visible(page, 'quedó exonerada'));
    await setRole(page, 'Miembro');
  });

  // Motion lab preferences persist locally
  await soft(P('motion lab'), async () => {
    await nav(page, '/motion');
    const card = page.locator('article', { hasText: 'Botón principal' }).first();
    await card.getByRole('radio', { name: /B · Sombra/ }).check();
    await card.getByRole('button', { name: 'Mantener' }).click();
    await page.reload();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cometa-hub-prototype:motion:v1') ?? '{}'));
    check(P('motion preference stored locally'), stored.experiments?.primaryButton?.variant === 'b' && stored.experiments?.primaryButton?.review === 'keep');
    const keys = await page.evaluate(() => Object.keys(localStorage));
    check(P('no synthetic state persisted unless opted in'), !keys.includes('cometa-hub-prototype:synthetic-state:v1'), keys.join(','));
    await shot('14-motion-lab');
  });

  check(P('no console/page errors'), consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  await browser.close();
}

await run('desktop', { width: 1280, height: 900 }, 'no-preference');
await run('mobile', { width: 390, height: 844 }, 'reduce');
console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} checks passed`);
process.exit(failures ? 1 : 0);
