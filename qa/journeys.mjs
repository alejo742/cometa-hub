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
  // On phones the view switch lives in the menu drawer.
  const menu = page.locator('.menu-button');
  if (await menu.isVisible()) await menu.click();
  await page.locator('.view-switch label', { hasText: role }).click();
  await page.waitForTimeout(300);
}
async function openHistory(page) {
  const h = page.locator('details#hist');
  if ((await h.count()) && !(await h.evaluate((d) => d.open))) await h.locator(':scope > summary').click();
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
    await page.waitForSelector('main h1');
  }
  check(P('home shows greeting and one next action'), (await visible(page, 'Hola')) && (await page.locator('main h1').count()) === 1);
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
    await nav(page, '/gestiones/a-val-libros');
    await page.waitForSelector('text=Lee:');
    await page.locator('main').getByRole('link', { name: 'Cómo presentar comprobantes de libros' }).click();
    check(P('J1 policy opens in context'), await visible(page, 'Aprobar un comprobante no significa'));
    await page.locator('main').getByRole('link', { name: /← Comprobante/ }).click();
    await page.waitForSelector('input[type=file]');

    const file = page.locator('input[type=file]').first();
    await file.setInputFiles(FIX('sintetico-foto.heic'));
    check(P('J1 unsupported HEIC explained'), await visible(page, 'HEIC aún no se aceptan'));
    await file.setInputFiles(FIX('sintetico-falso.png'));
    check(P('J1 mismatched PNG flagged unreadable'), await visible(page, 'su contenido no lo parece'));
    await file.setInputFiles(FIX('sintetico-vacio.pdf'));
    check(P('J1 empty file explained'), await visible(page, 'El archivo está vacío'));
    await file.setInputFiles(FIX('sintetico-valido.png'));
    await page.waitForSelector('text=Rellenar con un ejemplo');
    check(P('J1 local file not auto-filled (manual entry offered)'), (await page.locator('#f-merchant').inputValue()) === '');
    check(P('J1 local image preview shown'), await page.locator('.preview img').first().isVisible());
    await shot('02-local-file');

    await page.locator('select[id^=sample-]').first().selectOption('sample-libreria');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    check(P('J1 simulated proposal filled'), (await page.locator('#f-merchant').inputValue()) === 'Librería Campus Norte');
    await page.locator('#f-purchaseDate').fill('2026-11-19');
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await page.waitForSelector('text=Borrador guardado');
    check(P('J1 draft saved'), true);
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    check(P('J1 submit blocked until reviewed'), await visible(page, 'Los datos están correctos»'));
    await page.getByLabel('Los datos están correctos').check();
    await shot('03-review-fields');
    await page.getByRole('button', { name: 'Enviar', exact: true }).dblclick(); // double activation
    await page.waitForSelector('text=Recibimos tu envío');
    const ref1 = (await page.locator('.confirm-ref').innerText()).replace('Referencia', '').trim();
    check(P('J1 reference shown'), /CMT-2026-\d{4}/.test(ref1), ref1);
    check(P('J1 status shown'), await page.locator('main .screen-meta').getByText('Enviado').isVisible());
    await openHistory(page);
    check(P('J1 double click produced one revision'), await visible(page, 'Envíos (1)'));
    await shot('04-submitted');

    await setRole(page, 'Staff');
    await page.locator('main').getByRole('link', { name: /Valeria · Comprobante de libros/ }).click();
    await page.waitForSelector('text=Decisión');
    check(P('sidebar marks the open submission'), ((await page.locator('nav[aria-label="Principal"] a[aria-current="page"]').textContent()) ?? '').includes('Valeria'));
    check(P('J1 edited value keeps the proposal'), await visible(page, 'antes: 2026-11-18'));
    await page.locator('#msg').fill('La fecha del recibo no coincide con la que escribiste. ¿Puedes revisarla?');
    await page.getByLabel('Nota sobre Fecha').fill('Revisa la fecha impresa');
    await page.getByLabel('Ver cómo lo recibirá').check();
    check(P('J1 staff previews member-facing correction'), await visible(page, 'Así lo verá Valeria'));
    await shot('05-staff-review');
    await page.getByRole('button', { name: 'Pedir un cambio' }).click();
    await page.waitForURL('**/staff');

    await setRole(page, 'Miembro');
    await nav(page, '/gestiones/a-val-libros');
    check(P('J1 member sees correction'), await visible(page, 'Te pidieron un cambio'));
    check(P('J1 values prefilled from previous revision'), (await page.locator('#f-merchant').inputValue()) === 'Librería Campus Norte');
    await page.locator('#f-purchaseDate').fill('2026-11-18');
    await page.getByLabel('Los datos están correctos').check();
    await page.getByRole('button', { name: 'Reenviar con el cambio' }).click();
    await page.waitForSelector('text=Recibimos tu envío');
    await openHistory(page);
    check(P('J1 resubmission keeps both revisions'), await visible(page, 'Envíos (2)'));
    check(P('J1 history shows correction'), await visible(page, 'Pidieron un cambio'));
    await shot('06-resubmitted');
  });

  // ---------------- Journey 2: trajectory
  await soft(P('journey 2'), async () => {
    await nav(page, '/trayectoria/experiencia');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.locator('#exp-title').fill('Proyecto de visualización (sintético)');
    await page.locator('#exp-org').fill('Curso de datos (ficticio)');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    check(P('J2 missing start date not invented'), await visible(page, 'Indica el mes de inicio'));
    await page.locator('#exp-start').fill('2026-10');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    check(P('J2 experience added'), await visible(page, 'Proyecto de visualización (sintético)'));
    await nav(page, '/trayectoria/cv');
    await page.getByRole('button', { name: 'Leer mi CV' }).click();
    await page.waitForSelector('text=4 por decidir');
    await shot('07-cv-proposals');
    const card = (t) => page.locator('li.card', { hasText: t });
    await card('Tutora de matemáticas').getByRole('button', { name: 'Aceptar' }).click();
    await card('título').getByRole('button', { name: /Rechazar/ }).click();
    await page.waitForTimeout(200);
    await nav(page, '/trayectoria/experiencia');
    const titles = await page.locator('main .rows strong').allInnerTexts();
    check(P('J2 rejected change preserves original'), titles.includes('Asistente de investigación') && !titles.some((t) => t.includes('economía del desarrollo')), titles.join(' | '));
    await nav(page, '/trayectoria/cv');
    await card('Voluntaria').getByRole('button', { name: 'Aceptar' }).click();
    check(P('J2 accepting dateless proposal blocked'), await visible(page, 'Falta la fecha de inicio'));
    await card('Voluntaria').locator('input[type=month]').fill('2025-03');
    await card('Voluntaria').getByRole('button', { name: 'Aceptar' }).click();
    await card('Bio').getByRole('button', { name: /Rechazar/ }).click();
    check(P('J2 all decided'), await visible(page, 'Todo decidido'));
    await nav(page, '/trayectoria/reporte');
    await page.getByRole('button', { name: 'Confirmar mi trayectoria' }).click();
    await page.waitForSelector('text=Confirmado el');
    check(P('J2 dated snapshot confirmed'), (await page.locator('main h1').innerText()).includes('2026-2'));
    await shot('08-snapshot');
  });

  // ---------------- Journey 3: assigned mentors, meeting proposals, sign-up and staff assignment
  await soft(P('journey 3'), async () => {
    await nav(page, '/comunidad');
    check(P('J3 mentee sees assigned mentors'), (await visible(page, 'Te acompañan')) && (await page.locator('main li', { hasText: 'Lucía' }).first().isVisible()));
    await page.locator('main li', { hasText: 'Lucía' }).first().getByRole('link', { name: 'Agendar' }).click();
    await page.waitForURL('**/comunidad/reunion**');
    await page.waitForSelector('.slot');
    const firstSlot = await page.locator('.slot').first().innerText();
    check(P('J3 slots show both named zones'), firstSlot.includes('Nueva York') && firstSlot.includes('Madrid'), firstSlot.replace(/\n/g, ' '));
    check(P('J3 partial coverage disclosed'), await visible(page, 'disponibilidad parcial'));
    await page.locator('.slot').first().click();
    await shot('10-slots');
    await page.getByRole('button', { name: 'Enviar propuesta' }).click();
    await page.waitForSelector('text=Propuesta enviada');
    check(P('J3 proposal created with Lucía'), await visible(page, 'Con Lucía'));
    await page.locator('main').getByRole('link', { name: 'Mis mentorías' }).click();
    const lucMeeting = page.locator('main li', { hasText: 'Lucía · Mentoría' }).first();
    await lucMeeting.getByRole('button', { name: /Simular respuesta de Lucía/ }).click();
    check(P('J3 accepted state'), await waitVisible(lucMeeting.getByText('Confirmada')));

    // Declined (Ana, manual availability only)
    await nav(page, '/comunidad/reunion?con=p-ana');
    await page.waitForSelector('.slot');
    check(P('J3 manual availability gives Ana slots'), (await page.locator('.slot').count()) > 0);
    await page.locator('.slot').first().click();
    await page.getByRole('button', { name: 'Enviar propuesta' }).click();
    await page.waitForSelector('text=Propuesta enviada');
    await nav(page, '/comunidad');
    const anaMeeting = page.locator('main li', { hasText: 'Ana · ' }).first();
    await anaMeeting.getByRole('button', { name: /Simular respuesta de Ana/ }).click();
    check(P('J3 declined state offers another time'), (await waitVisible(anaMeeting.getByText('No pudo'))) && (await anaMeeting.getByRole('link', { name: 'Proponer otro horario' }).isVisible()));

    // No common time (Sofía, Tokyo)
    await nav(page, '/comunidad/reunion?con=p-sofia');
    await page.waitForSelector('text=No hay un horario común');
    check(P('J3 no-common-time offers a wider range'), await page.getByRole('button', { name: 'Ampliar una semana' }).isVisible());
    await shot('11-no-common-time');

    // Missing consent → simulated consent (Diego, disconnected calendar + manual availability)
    await page.getByLabel(/Sofía/).uncheck();
    await page.getByLabel(/Diego/).check();
    check(P('J3 missing consent blocks search'), await visible(page, 'Falta que acepten'));
    await page.getByRole('button', { name: /Simular que acepta/ }).click();
    await page.waitForSelector('.slot');
    check(P('J3 disconnected calendar shown as not fully known'), await page.locator('.coverage-list', { hasText: 'Diego' }).isVisible());

    // Sign up as mentor in the open call
    await nav(page, '/comunidad/convocatoria');
    await page.getByLabel('Postulación a becas').check();
    await page.getByLabel('1 persona').check();
    await page.getByRole('button', { name: 'Inscribirme' }).click();
    check(P('J3 mentor sign-up saved'), await visible(page, 'Estás inscrita/o'));

    // Staff: capacity full, then assign a mentee to Valeria
    await setRole(page, 'Staff');
    await nav(page, '/staff/mentorias/mc-2026-2');
    const mentorRow = (name) => page.locator('main ul.rows > li').filter({ has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }) });
    const mateo = mentorRow('Mateo');
    await mateo.locator('select').first().selectOption({ label: 'Sofía' });
    await mateo.getByRole('button', { name: /Asignar/ }).click();
    check(P('J3 capacity-full mentor cannot take more'), await visible(page, 'Mateo ya tiene 2 mentees'));
    await nav(page, '/staff/mentorias/mc-2027-1');
    const val = mentorRow('Valeria');
    await val.locator('select').first().selectOption({ label: 'Sofía' });
    await val.getByRole('button', { name: /Asignar/ }).click();
    check(P('J3 staff assigned a mentee'), await waitVisible(val.locator('.chips li', { hasText: 'Sofía' })));
    await setRole(page, 'Miembro');
    await nav(page, '/comunidad');
    check(P('J3 mentor sees assigned mentee'), (await visible(page, 'Acompañas')) && (await page.locator('main li', { hasText: 'Sofía' }).first().isVisible()));
  });

  // ---------------- Opportunities: staff publish with tags, share a link, members sign up
  await soft(P('opportunities'), async () => {
    await nav(page, '/');
    check(P('home shows what you must do and opportunities'), (await visible(page, 'Te necesitamos')) && (await page.locator('main .opp-card').count()) >= 2);
    await nav(page, '/oportunidades/op-feria');
    await page.getByRole('button', { name: 'Me apunto' }).click();
    check(P('opportunity question is required'), await visible(page, 'Responde la pregunta'));
    await page.getByLabel('¿En qué horario puedes ayudar?').fill('Tardes');
    await page.getByRole('button', { name: 'Me apunto' }).click();
    check(P('member signs up through the platform'), await visible(page, 'Estás inscrita/o'));
    await nav(page, '/oportunidades/op-ensayos');
    check(P('full opportunity refuses sign-ups'), (await visible(page, 'Ya no quedan cupos')) && (await page.getByRole('button', { name: 'Me apunto' }).count()) === 0);
    await setRole(page, 'Staff');
    await nav(page, '/staff/oportunidades/nueva');
    await page.locator('#op-title').fill('Voluntarios para el encuentro anual (sintético)');
    await page.getByLabel('Voluntariado').check();
    await page.locator('#op-custom').fill('Logística');
    await page.locator('#op-cap').fill('5');
    await page.getByRole('button', { name: 'Publicar' }).click();
    await page.waitForURL(/\/staff\/oportunidades\/op-/);
    const link = (await page.locator('.share-link').innerText()).trim();
    check(P('staff gets a shareable link'), /\/oportunidades\/op-/.test(link), link);
    await nav(page, '/staff/oportunidades/op-feria');
    check(P('staff sees sign-ups with answers'), await waitVisible(page.locator('main .rows li', { hasText: 'Valeria' }).filter({ hasText: 'Tardes' })));
    await setRole(page, 'Miembro');
    await nav(page, new URL(link).pathname);
    check(P('shared link opens the opportunity'), (await page.locator('main h1').innerText()).toLowerCase().includes('encuentro anual'));
    check(P('custom tag shown'), await visible(page, 'Logística'));
  });

  // ---------------- Becario-informed features
  await soft(P('features'), async () => {
    // Wellbeing: assigned therapist's booking page
    await nav(page, '/bienestar');
    const book = page.getByRole('link', { name: 'Agendar una sesión' });
    check(P('wellbeing opens assigned therapist booking page'), (await book.getAttribute('href'))?.startsWith('https://') === true);
    // Grades: own fields, no receipt samples
    await nav(page, '/gestiones/a-val-notas2');
    check(P('grades request asks for term and GPA'), (await page.locator('#f-term').isVisible()) && (await page.locator('#f-gpa').isVisible()) && (await page.locator('select[id^=sample-]').count()) === 0);
    // On-demand book receipt
    await nav(page, '/gestiones/nuevo/req-libros');
    await page.waitForURL(/\/gestiones\/a-/);
    check(P('book receipt starts on demand without a deadline'), (await page.locator('main h1').innerText()).toLowerCase().includes('comprobante de libros') && !(await page.locator('main .screen-meta').innerText()).includes('Vence'));
    // Education editing
    await nav(page, '/trayectoria/educacion');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await page.locator('#edu-inst').fill('Instituto de verano (ficticio)');
    await page.locator('#edu-prog').fill('Programa de verano');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    check(P('education entry added'), await visible(page, 'Instituto de verano (ficticio)'));
    // Staff: wellbeing assignment and request edit
    await setRole(page, 'Staff');
    await nav(page, '/staff/bienestar/terapeutas');
    await page.locator('#th-url-new').fill('http://no-seguro.example');
    await page.locator('#th-name-new').fill('Terapeuta QA (ficticia)');
    await page.getByRole('button', { name: 'Agregar terapeuta' }).click();
    check(P('therapist link must be https'), await visible(page, 'debe empezar con https'));
    await page.locator('#th-url-new').fill('https://example.org/agenda/qa');
    await page.getByRole('button', { name: 'Agregar terapeuta' }).click();
    check(P('staff adds a therapist'), await waitVisible(page.locator('main .rows li', { hasText: 'Terapeuta QA (ficticia)' })));
    await nav(page, '/staff/bienestar');
    await page.getByLabel('Ana').selectOption({ label: 'Terapeuta QA (ficticia)' });
    check(P('staff assigns the new therapist'), (await page.getByLabel('Ana').locator('option:checked').innerText()) === 'Terapeuta QA (ficticia)');
    await nav(page, '/staff/solicitudes/req-notas-2');
    await page.getByLabel('Camila').check();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    check(P('staff adds a person to a request'), (await visible(page, 'Cambios guardados')) && (await visible(page, 'Personas (3)')));
    await setRole(page, 'Miembro');
  });

  // ---------------- Journey 4: resource maintenance
  await soft(P('journey 4'), async () => {
    await setRole(page, 'Staff');
    await nav(page, '/staff/recursos/r-libros');
    await page.waitForSelector('#rb');
    await page.locator('#rb').fill(
      'Texto de ejemplo (no es política oficial).\n\n1. Sube un comprobante por compra.\n2. Si un recibo incluye compras de otra categoría, marca solo las líneas de libros: recibos mixtos se aceptan con nota.\n3. Aprobar un comprobante no significa que se registró un pago.',
    );
    await page.locator('#rr').fill('2027-04-01');
    await page.getByRole('button', { name: 'Publicar versión' }).click();
    check(P('J4 publish requires change note'), await visible(page, 'Escribe una nota de cambio'));
    await page.locator('#rn').fill('Aclara recibos mixtos');
    await page.getByRole('button', { name: 'Publicar versión' }).click();
    await page.waitForSelector('text=Versión 2 publicada');
    check(P('J4 version 2 published, v1 kept'), (await page.locator('.timeline li').count()) === 2);
    await page.getByRole('combobox', { name: 'Solicitud', exact: true }).selectOption({ label: 'Taller de entrevistas · ¿asistirás?' });
    await page.getByRole('button', { name: 'Vincular' }).click();
    check(P('J4 attached to request'), await visible(page, 'Vinculado a «Taller de entrevistas'));
    await shot('12-resource-editor');

    // Benefit category as data
    await nav(page, '/staff/beneficios/nueva');
    await page.locator('#bcode').fill('CONGRESO');
    await page.locator('#blabel').fill('Congresos académicos');
    await page.locator('#bpurpose').fill('Reembolso de inscripción a congresos (sintético).');
    await page.getByRole('button', { name: 'Crear categoría' }).click();
    check(P('new benefit category without code change'), await visible(page, 'Categoría «Congresos académicos» creada'));
    await nav(page, '/staff/beneficios/categorias');
    check(P('new category listed'), await visible(page, 'Congresos académicos'));
    await nav(page, '/staff/beneficios/asignaciones');
    check(P('currencies listed separately'), (await visible(page, 'CLP')) && (await visible(page, 'USD')));
    await shot('13-benefits');

    await setRole(page, 'Miembro');
    await nav(page, '/recursos');
    await page.locator('#rq').fill('recibos mixtos');
    check(P('J4 member finds new version by search'), await page.locator('.result-link', { hasText: 'Cómo presentar comprobantes de libros' }).isVisible());
    await nav(page, '/gestiones/a-val-taller');
    const link = page.locator('main').getByRole('link', { name: 'Cómo presentar comprobantes de libros' });
    check(P('J4 resource visible from the request'), await link.isVisible());
    await link.click();
    check(P('J4 request links to version 2'), await waitVisible(page.locator('main .screen-meta', { hasText: 'v2' })));
    await nav(page, '/gestiones/a-val-taller');
    // Response-required / attendance optional
    await page.getByLabel('No asistiré esta vez').check();
    await page.getByRole('button', { name: 'Enviar respuesta' }).click();
    await page.waitForSelector('text=Recibimos tu envío');
    check(P('optional attendance: "no" completes response'), await page.locator('main .screen-meta').getByText('Completado').isVisible());
  });

  // Conditional request: link does not complete; N/A with basis.
  await soft(P('conditional'), async () => {
    await nav(page, '/gestiones/a-val-trib');
    await page.getByLabel('No cambió').check();
    await page.getByRole('button', { name: 'Confirmar que no aplica' }).click();
    check(P('not applicable is distinct state'), await page.locator('main .screen-meta').getByText('No aplica').isVisible().catch(() => false) || (await visible(page, 'No aplica')));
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
    await page.getByLabel('Los datos están correctos').check();
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await page.waitForSelector('text=No sabemos si llegó');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await page.waitForSelector('text=Ya teníamos tu envío');
    await openHistory(page);
    check(P('retry after lost response is idempotent'), await visible(page, 'Envíos (1)'));
    await page.goto(BASE + '/ajustes');
    await page.getByLabel('Simular que se pierde la respuesta').uncheck();
  });

  // Unreadable sample + manual path
  await soft(P('unreadable sample'), async () => {
    await page.goto(BASE + '/gestiones/a-val-libros');
    await page.locator('select[id^=sample-]').first().selectOption('sample-danado');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    check(P('damaged file has manual path'), await visible(page, 'completa los datos'));
    await page.locator('select[id^=sample-]').first().selectOption('sample-sin-total');
    await page.getByRole('button', { name: 'Usar ejemplo' }).first().click();
    check(P('missing total not invented'), (await page.locator('#f-total').inputValue()) === '');
  });

  // Staff exonerate (waive) an open assignment with a reason; history is kept
  await soft(P('waive open assignment'), async () => {
    await setRole(page, 'Staff');
    await nav(page, '/staff/esperando');
    const row = page.locator('section[aria-labelledby="open-assignments"] li', { hasText: 'Diego · Reporte de trayectoria' }).first();
    await row.getByRole('button', { name: /Exonerar a Diego/ }).click();
    await row.getByRole('button', { name: 'Confirmar exoneración' }).click();
    check(P('waive without reason is refused'), await visible(page, 'Indica el motivo'));
    await row.getByLabel('Motivo').fill('Actualización recibida por otro canal (sintético).');
    await row.getByRole('button', { name: 'Confirmar exoneración' }).click();
    check(P('waived assignment leaves the open list'),
      await page.locator('section[aria-labelledby="open-assignments"] li', { hasText: 'Diego · Reporte de trayectoria' }).waitFor({ state: 'detached', timeout: 3000 }).then(() => true).catch(() => false));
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
