// SYNTHETIC FIXTURES ONLY. Every person, institution, amount and document here is invented for the prototype.
// Amounts are illustrative and are not Cometa figures or policy.

import { zonedWallTimeToInstant } from '../domain/time';
import { NO_DEADLINE } from '../domain/requests';
import type { Interval, WorkingWindow } from '../domain/meetings';
import type {
  AvailabilityProfile,
  BenefitAward,
  BenefitDefinition,
  CoverageNote,
  Disbursement,
  MeetingRequest,
  MentorCall,
  MentorPair,
  MentorSignup,
  Membership,
  Person,
  Profile,
  ProfileSnapshot,
  ProposedProfileChange,
  RequestAssignment,
  RequestDefinition,
  Resource,
  Therapist,
  TherapistAssignment,
  Opportunity,
  OpportunitySignup,
  Submission,
} from '../domain/types';

// Who is acting. Demo mode uses the synthetic member and reviewer; connected mode sets both to the
// person linked to the signed-in account. ES module bindings are live, so importers see updates.
export const DEMO_ME = 'p-valeria';
export const DEMO_REVIEWER = 'p-carmen';
export let ME: string = DEMO_ME;
export let STAFF_REVIEWER: string = DEMO_REVIEWER;
export function setIdentity(me: string, reviewer: string) {
  ME = me;
  STAFF_REVIEWER = reviewer;
}

/** Local wall time → instant. `date` is YYYY-MM-DD, `time` is HH:MM. */
export function at(date: string, time: string, tz: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return zonedWallTimeToInstant(y, m, d, hh * 60 + mm, tz);
}

const NY = 'America/New_York';
const LIMA = 'America/Lima';
const LA = 'America/Los_Angeles';
const MAD = 'Europe/Madrid';
const TYO = 'Asia/Tokyo';

export const people: Person[] = [
  { id: 'p-valeria', preferredName: 'Valeria', fullName: 'Valeria Quispe (ficticia)', pronouns: 'ella', timeZone: NY, locale: 'es-PE', lifecycle: 'student', currentCity: 'Northfield, EE. UU.', avatarColor: 'green' },
  { id: 'p-diego', preferredName: 'Diego', fullName: 'Diego Huamán (ficticio)', pronouns: 'él', timeZone: LA, locale: 'es-PE', lifecycle: 'student', currentCity: 'Costa Oeste, EE. UU.', avatarColor: 'yellow' },
  { id: 'p-lucia', preferredName: 'Lucía', fullName: 'Lucía Mamani (ficticia)', pronouns: 'ella', timeZone: MAD, locale: 'es-PE', lifecycle: 'graduating', currentCity: 'Madrid, España', avatarColor: 'pink' },
  { id: 'p-mateo', preferredName: 'Mateo', fullName: 'Mateo Torres (ficticio)', pronouns: 'él', timeZone: LIMA, locale: 'es-PE', lifecycle: 'alumni', currentCity: 'Lima, Perú', avatarColor: 'snow' },
  { id: 'p-sofia', preferredName: 'Sofía', fullName: 'Sofía Ccori (ficticia)', pronouns: 'ella', timeZone: TYO, locale: 'es-PE', lifecycle: 'student', currentCity: 'Tokio, Japón', avatarColor: 'green' },
  { id: 'p-ana', preferredName: 'Ana', fullName: 'Ana Rojas (ficticia)', pronouns: 'ella', timeZone: LIMA, locale: 'es-PE', lifecycle: 'alumni', currentCity: 'Arequipa, Perú', avatarColor: 'yellow' },
  { id: 'p-renato', preferredName: 'Renato', fullName: 'Renato Salas (ficticio)', pronouns: 'él', timeZone: 'America/Santiago', locale: 'es-PE', lifecycle: 'student', currentCity: 'Santiago, Chile', avatarColor: 'pink' },
  { id: 'p-camila', preferredName: 'Camila', fullName: 'Camila Paredes (ficticia)', pronouns: 'ella', timeZone: NY, locale: 'es-PE', lifecycle: 'student', currentCity: 'Nueva Inglaterra, EE. UU.', avatarColor: 'snow' },
  { id: 'p-carmen', preferredName: 'Carmen', fullName: 'Carmen (revisora ficticia)', timeZone: LIMA, locale: 'es-PE', lifecycle: 'staff', currentCity: 'Lima, Perú', avatarColor: 'pink' },
  { id: 'p-jorge', preferredName: 'Jorge', fullName: 'Jorge (coordinación ficticia)', timeZone: LIMA, locale: 'es-PE', lifecycle: 'staff', currentCity: 'Lima, Perú', avatarColor: 'yellow' },
];

// Membership basis, program cohort and graduation year are intentionally different concepts.
export const memberships: Membership[] = [
  { id: 'm-1', personId: 'p-valeria', program: 'Comunidad Cometa', cohort: 'Cohorte 2024', basis: 'cometa_funded', startsOn: '2024-08-01', status: 'active' },
  { id: 'm-2', personId: 'p-diego', program: 'Comunidad Cometa', cohort: 'Cohorte 2023', basis: 'university_aid', startsOn: '2023-08-01', status: 'active' },
  { id: 'm-3', personId: 'p-lucia', program: 'Comunidad Cometa', cohort: 'Cohorte 2022', basis: 'cometa_funded', startsOn: '2022-08-01', status: 'active' },
  { id: 'm-4', personId: 'p-mateo', program: 'Comunidad Cometa', cohort: 'Cohorte 2019', basis: 'alumni', startsOn: '2019-08-01', status: 'alumni' },
  { id: 'm-5', personId: 'p-sofia', program: 'Comunidad Cometa', cohort: 'Cohorte 2025', basis: 'university_aid', startsOn: '2025-08-01', status: 'active' },
  { id: 'm-6', personId: 'p-ana', program: 'Comunidad Cometa', cohort: 'Cohorte 2020', basis: 'alumni', startsOn: '2020-08-01', status: 'alumni' },
  { id: 'm-7', personId: 'p-renato', program: 'Comunidad Cometa', cohort: 'Cohorte 2025', basis: 'cometa_funded', startsOn: '2025-03-01', status: 'active' },
  { id: 'm-8', personId: 'p-camila', program: 'Comunidad Cometa', cohort: 'Cohorte 2024', basis: 'cometa_funded', startsOn: '2024-08-01', status: 'active' },
];

export const graduationYears: Record<string, number> = {
  'p-valeria': 2028,
  'p-diego': 2027,
  'p-lucia': 2026,
  'p-mateo': 2023,
  'p-sofia': 2029,
  'p-ana': 2024,
  'p-renato': 2029,
  'p-camila': 2028,
};

export const profiles: Profile[] = [
  {
    personId: 'p-valeria',
    bio: 'Estudio Economía y Computación. Me interesa usar datos para mejorar la educación pública en Perú.',
    topics: ['Economía', 'Datos', 'Postulación a becas'],
    education: [
      { id: 'edu-1', institution: 'Colegio Northfield (ficticio)', program: 'Pregrado', major: 'Economía y Computación', expectedGraduationYear: 2028, calendar: 'trimestres', startedOn: '2024-09-01' },
      { id: 'edu-0', institution: 'Colegio de Alto Rendimiento (ficticio)', program: 'Secundaria', major: '—', expectedGraduationYear: 2023, calendar: 'semestres', startedOn: '2021-03-01', endedOn: '2023-12-15' },
    ],
    experiences: [
      { id: 'exp-1', kind: 'research', title: 'Asistente de investigación', organization: 'Laboratorio de Datos Sociales (ficticio)', startMonth: '2026-06', endMonth: '2026-08', description: 'Limpieza de encuestas de hogares y visualizaciones.', source: 'manual' },
      { id: 'exp-2', kind: 'project', title: 'App de horarios del club peruano', organization: 'Club estudiantil (ficticio)', startMonth: '2025-10', description: 'App web pequeña para coordinar reuniones del club.', source: 'manual' },
    ],
    peerVisible: { bio: true, experiences: true, education: true },
    updatedAt: Date.parse('2026-09-20T15:00:00Z'),
  },
];

export const profileSnapshots: ProfileSnapshot[] = [
  {
    id: 'snap-2026-1',
    personId: 'p-valeria',
    assignmentId: 'a-val-tray-prev',
    periodLabel: 'Reporte 2026-1',
    confirmedAt: Date.parse('2026-04-10T18:00:00Z'),
    content: {
      personId: 'p-valeria',
      bio: 'Estudio Economía. Me interesa la educación pública.',
      topics: ['Economía'],
      education: [],
      experiences: [],
    },
  },
];

/** Simulated CV extraction proposals (deterministic; the CV file is never read). */
export const cvProposals: ProposedProfileChange[] = [
  {
    id: 'cv-1',
    kind: 'add-experience',
    proposed: { id: 'exp-new-1', kind: 'work', title: 'Tutora de matemáticas', organization: 'Centro de Tutoría (ficticio)', startMonth: '2026-09', description: 'Tutorías semanales de cálculo para primer año.', source: 'cv-simulated' },
    provenance: 'Simulación · sección «Experiencia», línea 3',
    confidence: 'alta',
    state: 'pending',
  },
  {
    id: 'cv-2',
    kind: 'update-experience',
    targetExperienceId: 'exp-1',
    field: 'title',
    original: 'Asistente de investigación',
    proposed: 'Asistente de investigación en economía del desarrollo',
    provenance: 'Simulación · sección «Investigación», línea 1',
    confidence: 'media',
    state: 'pending',
  },
  {
    id: 'cv-3',
    kind: 'update-bio',
    field: 'bio',
    original: 'Estudio Economía y Computación. Me interesa usar datos para mejorar la educación pública en Perú.',
    proposed: 'Estudio Economía y Computación. Uso datos para entender y mejorar la educación pública en Perú.',
    provenance: 'Simulación · resumen inicial del CV',
    confidence: 'baja',
    state: 'pending',
  },
  {
    id: 'cv-4',
    kind: 'add-experience',
    proposed: { id: 'exp-new-2', kind: 'volunteering', title: 'Voluntaria de orientación vocacional', organization: 'Colectivo escolar (ficticio)', startMonth: '', description: 'Charlas para estudiantes de secundaria.', source: 'cv-simulated' },
    provenance: 'Simulación · sección «Voluntariado»; fecha no encontrada, no la inventamos',
    confidence: 'baja',
    state: 'pending',
  },
];

// ---------------------------------------------------------------- resources

const pub = (iso: string) => Date.parse(iso);

export const resources: Resource[] = [
  {
    id: 'r-libros',
    kind: 'policy',
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Cómo presentar comprobantes de libros',
        summary: 'Qué cuenta como comprobante, qué datos revisamos y qué pasa después.',
        body:
          'Texto de ejemplo (no es política oficial).\n\n1. Sube un comprobante por compra: boleta, factura o recibo digital.\n2. Debe verse el comercio, la fecha, el total y la moneda.\n3. Si un recibo incluye otras compras, indícalo en la nota.\n4. Aprobar un comprobante no significa que se registró un pago: los pagos se registran por separado.',
        owner: 'Equipo de beneficios (ficticio)',
        audiences: ['Becarios con beneficio de libros'],
        topics: ['Beneficios', 'Comprobantes', 'Libros'],
        reviewBy: '2027-03-01',
        publishedAt: pub('2026-08-01T15:00:00Z'),
        changeNote: 'Primera versión en el Hub.',
      },
    ],
  },
  {
    id: 'r-cv',
    kind: 'guide',
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Guía para tu trayectoria viva',
        summary: 'Cómo mantener tu educación, experiencia y bio al día sin rehacer formularios.',
        body: 'Texto de ejemplo.\n\nActualiza tu trayectoria cuando algo cambie. En cada periodo de reporte solo revisas los cambios y confirmas una foto fechada.',
        owner: 'Coordinación de comunidad (ficticia)',
        audiences: ['Toda la comunidad'],
        topics: ['Trayectoria', 'CV'],
        reviewBy: '2027-01-15',
        publishedAt: pub('2026-09-01T15:00:00Z'),
        changeNote: 'Versión inicial.',
      },
    ],
  },
  {
    id: 'r-mentoria',
    kind: 'guide',
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Cómo pedir una mentoría',
        summary: 'Escribe tu objetivo, propone pocas fechas y respeta el cupo de cada mentor.',
        body: 'Texto de ejemplo.\n\nCuenta en dos líneas qué necesitas. Propón un horario común; nada queda agendado hasta que ambas personas confirmen.',
        owner: 'Coordinación de comunidad (ficticia)',
        audiences: ['Toda la comunidad'],
        topics: ['Mentoría', 'Comunidad'],
        reviewBy: '2026-11-15',
        publishedAt: pub('2026-05-01T15:00:00Z'),
        changeNote: 'Versión inicial.',
      },
    ],
  },
  {
    id: 'r-viajes',
    kind: 'policy',
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Viajes: itinerario no es comprobante de pago',
        summary: 'El itinerario muestra fechas y ruta; el comprobante de compra muestra cuánto pagaste.',
        body: 'Texto de ejemplo.\n\nPara evidencia de viaje sube ambos documentos cuando se pidan. Un itinerario por sí solo no prueba el monto pagado.',
        owner: 'Equipo de beneficios (ficticio)',
        audiences: ['Becarios con beneficio de viaje'],
        topics: ['Viajes', 'Comprobantes', 'Beneficios'],
        reviewBy: '2027-02-01',
        publishedAt: pub('2026-07-01T15:00:00Z'),
        changeNote: 'Versión inicial.',
      },
    ],
  },
  {
    id: 'r-tributario',
    kind: 'policy',
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Formulario tributario: solo si algo cambió',
        summary: 'Si tus datos no cambiaron, marca «No aplica». No necesitas reenviar nada.',
        body: 'Texto de ejemplo.\n\nAbrir el enlace externo no marca la solicitud como completa. Cuando termines, vuelve aquí y confirma.',
        owner: 'Operaciones del programa (ficticio)',
        audiences: ['Becarios en EE. UU.'],
        topics: ['Documentos', 'Impuestos'],
        reviewBy: '2027-06-01',
        externalUrl: 'https://example.org/formulario-ficticio',
        publishedAt: pub('2026-11-01T15:00:00Z'),
        changeNote: 'Versión inicial.',
      },
    ],
  },
  {
    id: 'r-invierno',
    kind: 'guide',
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Planes de invierno y vivienda',
        summary: 'Las reglas de vivienda cambian según tu universidad. Revisa la sección que te corresponde.',
        body: 'Texto de ejemplo.\n\nCada universidad tiene fechas propias de cierre de residencias. Consulta a tu oficina de vivienda.',
        owner: 'Coordinación de comunidad (ficticia)',
        audiences: ['Estudiantes en EE. UU.'],
        topics: ['Vivienda', 'Invierno'],
        reviewBy: '2026-10-30',
        publishedAt: pub('2026-10-01T15:00:00Z'),
        changeNote: 'Versión inicial.',
      },
    ],
  },
  {
    id: 'r-bienestar',
    kind: 'booking',
    restricted: true,
    archived: false,
    versions: [
      {
        version: 1,
        title: 'Agendar con el equipo de bienestar',
        summary: 'Punto de entrada reservado para pedir una cita. Solo tú ves que lo usaste.',
        body: 'Texto de ejemplo.\n\nEste prototipo solo muestra el punto de entrada. No guarda motivos, cuestionarios ni notas.',
        owner: 'Equipo de bienestar (ficticio)',
        audiences: ['Toda la comunidad'],
        topics: ['Bienestar', 'Citas'],
        reviewBy: '2027-01-30',
        publishedAt: pub('2026-08-15T15:00:00Z'),
        changeNote: 'Versión inicial.',
      },
    ],
  },
];

// ---------------------------------------------------------------- benefits

export const benefitDefinitions: BenefitDefinition[] = [
  {
    id: 'b-libros',
    code: 'LIBROS',
    label: 'Libros y materiales',
    purpose: 'Materiales de estudio del año académico.',
    fundingMode: 'advance_with_evidence',
    period: 'academic_year',
    evidence: [{ id: 'ev-recibo', label: 'Comprobante de compra', required: true }],
    fields: [
      { key: 'merchant', label: 'Comercio', type: 'text', required: true },
      { key: 'purchaseDate', label: 'Fecha de compra', type: 'date', required: true },
      { key: 'total', label: 'Total', type: 'money', required: true },
    ],
    policyResourceId: 'r-libros',
    createdAt: pub('2026-07-01T15:00:00Z'),
    createdBy: 'p-carmen',
  },
  {
    id: 'b-vuelo',
    code: 'VUELO',
    label: 'Vuelo anual',
    purpose: 'Un viaje de ida y vuelta por año de viaje.',
    fundingMode: 'advance_with_evidence',
    period: 'travel_year',
    evidence: [
      { id: 'ev-itinerario', label: 'Itinerario', required: true },
      { id: 'ev-compra', label: 'Comprobante de compra', required: true },
    ],
    fields: [
      { key: 'merchant', label: 'Aerolínea o agencia', type: 'text', required: true },
      { key: 'purchaseDate', label: 'Fecha de compra', type: 'date', required: true },
      { key: 'total', label: 'Total pagado', type: 'money', required: true },
    ],
    policyResourceId: 'r-viajes',
    createdAt: pub('2026-07-01T15:00:00Z'),
    createdBy: 'p-carmen',
  },
  {
    id: 'b-estipendio',
    code: 'ESTIPENDIO',
    label: 'Estipendio mensual',
    purpose: 'Apoyo mensual durante el periodo académico. No requiere comprobantes.',
    fundingMode: 'allowance_no_evidence',
    period: 'month',
    evidence: [],
    fields: [],
    createdAt: pub('2026-07-01T15:00:00Z'),
    createdBy: 'p-carmen',
  },
];

export const awards: BenefitAward[] = [
  { id: 'aw-val-libros', personId: 'p-valeria', benefitId: 'b-libros', amount: { amountMinor: 40000, currency: 'USD' }, periodLabel: 'Año académico 2026-27', fundingSource: 'cometa', approvalNote: 'Asignación explícita (sintética).' },
  { id: 'aw-val-est', personId: 'p-valeria', benefitId: 'b-estipendio', amount: { amountMinor: 50000, currency: 'USD' }, periodLabel: 'Mensual, sep 2026 – may 2027', fundingSource: 'cometa', approvalNote: 'Asignación explícita (sintética).' },
  { id: 'aw-ren-libros', personId: 'p-renato', benefitId: 'b-libros', amount: { amountMinor: 250000, currency: 'CLP' }, periodLabel: 'Año académico 2026', fundingSource: 'cometa', approvalNote: 'Asignación explícita (sintética).' },
  { id: 'aw-cam-libros', personId: 'p-camila', benefitId: 'b-libros', amount: { amountMinor: 35000, currency: 'USD' }, periodLabel: 'Año académico 2026-27', fundingSource: 'cometa', approvalNote: 'Asignación explícita (sintética).' },
];

export const disbursements: Disbursement[] = [
  { id: 'd-1', awardId: 'aw-val-libros', amount: { amountMinor: 40000, currency: 'USD' }, state: 'recorded', date: '2026-09-02', note: 'Adelanto registrado (sintético).' },
  { id: 'd-2', awardId: 'aw-val-est', amount: { amountMinor: 50000, currency: 'USD' }, state: 'recorded', date: '2026-11-01', note: 'Noviembre (sintético).' },
  { id: 'd-3', awardId: 'aw-val-est', amount: { amountMinor: 50000, currency: 'USD' }, state: 'scheduled', date: '2026-12-01', note: 'Diciembre: programado, aún no registrado.' },
  { id: 'd-4', awardId: 'aw-ren-libros', amount: { amountMinor: 250000, currency: 'CLP' }, state: 'recorded', date: '2026-03-10', note: 'Adelanto registrado (sintético).' },
];

export const coverageNotes: CoverageNote[] = [
  { id: 'cov-1', personId: 'p-valeria', benefitId: 'b-vuelo', reason: 'Vuelo 2026 cubierto por ayuda universitaria (dato sintético).', effectiveFrom: '2026-01-01' },
];

// ---------------------------------------------------------------- requests

const due = (date: string, tz = NY) => at(date, '23:59', tz);

export const requestDefinitions: RequestDefinition[] = [
  {
    id: 'req-libros',
    title: 'Comprobante de libros',
    kind: 'evidence',
    onDemand: true,
    description: 'Sube un comprobante cada vez que compres libros o materiales.',
    benefitId: 'b-libros',
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'staff_verified',
    allowNotApplicable: false,
    resourceIds: ['r-libros'],
    owner: 'Equipo de beneficios (ficticio)',
    audienceNote: 'Personas con asignación de libros.',
    opensAt: pub('2026-11-15T15:00:00Z'),
    defaultDueAt: due('2026-12-12'),
  },
  {
    id: 'req-tray',
    title: 'Reporte de trayectoria · 2026-2',
    kind: 'profile_update',
    description: 'Revisa tu educación, experiencia y bio, y confirma una foto fechada para este periodo.',
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'self_reported',
    allowNotApplicable: false,
    resourceIds: ['r-cv'],
    owner: 'Coordinación de comunidad (ficticia)',
    audienceNote: 'Toda la comunidad estudiantil.',
    opensAt: pub('2026-11-20T15:00:00Z'),
    defaultDueAt: due('2026-12-15'),
  },
  {
    id: 'req-taller',
    title: 'Taller de entrevistas · ¿asistirás?',
    kind: 'response',
    description: 'La asistencia es opcional, pero necesitamos tu respuesta (sí o no) para organizar los cupos.',
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'self_reported',
    allowNotApplicable: false,
    resourceIds: [],
    owner: 'Coordinación de comunidad (ficticia)',
    audienceNote: 'Toda la comunidad.',
    opensAt: pub('2026-11-25T15:00:00Z'),
    defaultDueAt: due('2026-12-08'),
    capacity: { seats: 20, taken: 14 },
  },
  {
    id: 'req-trib',
    title: 'Formulario tributario · solo si algo cambió',
    kind: 'conditional_document',
    description: 'Si tu información tributaria cambió, completa el formulario externo y confirma aquí. Si no cambió, marca «No aplica».',
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'self_reported',
    allowNotApplicable: true,
    resourceIds: ['r-tributario'],
    owner: 'Operaciones del programa (ficticio)',
    audienceNote: 'Becarios en EE. UU.',
    opensAt: pub('2026-11-20T15:00:00Z'),
    defaultDueAt: due('2026-12-20'),
    externalUrl: 'https://example.org/formulario-ficticio',
  },
  {
    id: 'req-notas',
    title: 'Notas del periodo 2026-1',
    kind: 'evidence',
    description: 'Sube el reporte de notas del periodo.',
    evidence: [{ id: 'ev-notas', label: 'Reporte de notas', required: true }],
    fields: [
      { key: 'term', label: 'Periodo', type: 'text', required: true },
      { key: 'gpa', label: 'Promedio del periodo', type: 'number', required: false },
    ],
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'staff_verified',
    allowNotApplicable: false,
    resourceIds: [],
    owner: 'Operaciones del programa (ficticio)',
    audienceNote: 'Toda la comunidad estudiantil.',
    opensAt: pub('2026-07-15T15:00:00Z'),
    defaultDueAt: due('2026-08-10'),
  },
  {
    id: 'req-vuelo',
    title: 'Evidencia de vuelo anual 2026',
    kind: 'evidence',
    description: 'Itinerario y comprobante de compra del vuelo anual.',
    benefitId: 'b-vuelo',
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'staff_verified',
    allowNotApplicable: false,
    resourceIds: ['r-viajes'],
    owner: 'Equipo de beneficios (ficticio)',
    audienceNote: 'Personas con beneficio de vuelo.',
    opensAt: pub('2026-01-10T15:00:00Z'),
    defaultDueAt: due('2026-02-28'),
  },
  {
    id: 'req-notas-2',
    title: 'Notas del periodo 2026-2',
    kind: 'evidence',
    description: 'Sube el reporte de notas del periodo.',
    evidence: [{ id: 'ev-notas', label: 'Reporte de notas', required: true }],
    fields: [
      { key: 'term', label: 'Periodo', type: 'text', required: true },
      { key: 'gpa', label: 'Promedio del periodo', type: 'number', required: false },
    ],
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'staff_verified',
    allowNotApplicable: false,
    resourceIds: [],
    owner: 'Operaciones del programa (ficticio)',
    audienceNote: 'Toda la comunidad estudiantil.',
    opensAt: pub('2026-12-01T15:00:00Z'),
    defaultDueAt: due('2027-01-20'),
  },
  {
    id: 'req-connect',
    title: 'Viaje a Connect 2026 · pasajes',
    kind: 'evidence',
    description: 'Sube el itinerario y el comprobante de compra de tus pasajes.',
    benefitId: 'b-vuelo',
    responseRequired: true,
    attendanceRequired: false,
    completionRule: 'staff_verified',
    allowNotApplicable: false,
    resourceIds: ['r-viajes'],
    owner: 'Equipo de beneficios (ficticio)',
    audienceNote: 'Personas con viaje asignado a Connect.',
    opensAt: pub('2026-11-20T15:00:00Z'),
    defaultDueAt: due('2026-12-18'),
  },
];

const t = (iso: string) => Date.parse(iso);

export const assignments: RequestAssignment[] = [
  { id: 'a-val-libros', requestId: 'req-libros', personId: 'p-valeria', state: 'assigned', dueAt: NO_DEADLINE, timeZone: NY, history: [], onDemand: true },
  { id: 'a-val-notas2', requestId: 'req-notas-2', personId: 'p-valeria', state: 'assigned', dueAt: due('2027-01-20'), timeZone: NY, history: [] },
  { id: 'a-die-notas2', requestId: 'req-notas-2', personId: 'p-diego', state: 'assigned', dueAt: due('2027-01-20', LA), timeZone: LA, history: [] },
  { id: 'a-val-connect', requestId: 'req-connect', personId: 'p-valeria', state: 'assigned', dueAt: due('2026-12-18'), timeZone: NY, history: [] },
  { id: 'a-val-tray', requestId: 'req-tray', personId: 'p-valeria', state: 'assigned', dueAt: due('2026-12-15'), timeZone: NY, history: [] },
  { id: 'a-val-taller', requestId: 'req-taller', personId: 'p-valeria', state: 'assigned', dueAt: due('2026-12-08'), timeZone: NY, history: [] },
  { id: 'a-val-trib', requestId: 'req-trib', personId: 'p-valeria', state: 'assigned', dueAt: due('2026-12-20'), timeZone: NY, history: [] },
  {
    id: 'a-val-notas', requestId: 'req-notas', personId: 'p-valeria', state: 'completed', dueAt: due('2026-08-10'), timeZone: NY,
    history: [
      { at: t('2026-08-04T20:00:00Z'), from: 'assigned', to: 'submitted', actor: 'p-valeria' },
      { at: t('2026-08-06T14:00:00Z'), from: 'submitted', to: 'completed', actor: 'p-carmen', note: 'Recibido y verificado.' },
    ],
  },
  {
    id: 'a-val-vuelo', requestId: 'req-vuelo', personId: 'p-valeria', state: 'waived', dueAt: due('2026-02-28'), timeZone: NY,
    basis: 'Vuelo cubierto por ayuda universitaria (sintético).',
    history: [{ at: t('2026-01-22T15:00:00Z'), from: 'assigned', to: 'waived', actor: 'p-carmen', note: 'Vuelo cubierto por ayuda universitaria (sintético).' }],
  },
  { id: 'a-die-tray', requestId: 'req-tray', personId: 'p-diego', state: 'in_progress', dueAt: due('2026-12-15', LA), timeZone: LA, history: [{ at: t('2026-11-28T18:00:00Z'), from: 'assigned', to: 'in_progress', actor: 'p-diego' }] },
  {
    id: 'a-ren-libros', requestId: 'req-libros', personId: 'p-renato', state: 'in_review', dueAt: NO_DEADLINE, timeZone: 'America/Santiago', onDemand: true,
    history: [
      { at: t('2026-11-29T22:00:00Z'), from: 'assigned', to: 'submitted', actor: 'p-renato' },
      { at: t('2026-11-30T14:00:00Z'), from: 'submitted', to: 'in_review', actor: 'p-carmen' },
    ],
  },
  {
    id: 'a-cam-libros', requestId: 'req-libros', personId: 'p-camila', state: 'submitted', dueAt: NO_DEADLINE, timeZone: NY, onDemand: true,
    history: [{ at: t('2026-12-01T21:00:00Z'), from: 'assigned', to: 'submitted', actor: 'p-camila' }],
  },
];

export const submissions: Submission[] = [
  {
    id: 's-val-notas', assignmentId: 'a-val-notas', ownerId: 'p-valeria',
    revisions: [
      {
        number: 1, reference: 'CMT-2026-0412', submittedAt: t('2026-08-04T20:00:00Z'), idempotencyKey: 'fixture-notas-1',
        values: { term: { value: '2026-1' }, gpa: { value: '3.6' } }, policyVersions: [],
        evidence: [{ id: 'ev-n1', requirementId: 'ev-notas', origin: 'synthetic-sample', fileName: 'notas-2026-1-ejemplo.pdf', mimeType: 'application/pdf', sizeBytes: 98_000, checksum: 'sim-notas', pages: 1, extraction: 'confirmed' }],
        reviews: [{ id: 'rv-n1', reviewerId: 'p-carmen', decision: 'approved', message: 'Recibido y verificado.', fieldNotes: {}, at: t('2026-08-06T14:00:00Z') }],
      },
    ],
  },
  {
    id: 's-ren-libros', assignmentId: 'a-ren-libros', ownerId: 'p-renato',
    revisions: [
      {
        number: 1, reference: 'CMT-2026-0977', submittedAt: t('2026-11-29T22:00:00Z'), idempotencyKey: 'fixture-ren-1',
        values: {
          merchant: { value: 'Librería del Centro (ficticia)', proposed: 'Librería del Centro (ficticia)', provenance: 'Simulación', confidence: 'alta' },
          purchaseDate: { value: '2026-11-02', proposed: '2026-11-02', provenance: 'Simulación', confidence: 'media' },
          total: { value: '48000', proposed: '48000', provenance: 'Simulación', confidence: 'alta' },
          currency: { value: 'CLP', proposed: 'CLP', provenance: 'Simulación', confidence: 'alta' },
        },
        policyVersions: [{ resourceId: 'r-libros', version: 1 }],
        evidence: [
          { id: 'ev-r1', requirementId: 'ev-recibo', origin: 'synthetic-sample', fileName: 'boleta-libreria-ejemplo.jpg', mimeType: 'image/jpeg', sizeBytes: 220_000, checksum: 'sim-dup-7781', pages: 1, extraction: 'confirmed' },
          { id: 'ev-r2', requirementId: 'ev-recibo', origin: 'synthetic-sample', fileName: 'boleta-libreria-ejemplo-copia.jpg', mimeType: 'image/jpeg', sizeBytes: 220_000, checksum: 'sim-dup-7781', pages: 1, extraction: 'confirmed', duplicateOf: 'ev-r1' },
        ],
        reviews: [],
      },
    ],
  },
  {
    id: 's-cam-libros', assignmentId: 'a-cam-libros', ownerId: 'p-camila',
    revisions: [
      {
        number: 1, reference: 'CMT-2026-1003', submittedAt: t('2026-12-01T21:00:00Z'), idempotencyKey: 'fixture-cam-1',
        values: {
          merchant: { value: 'Cooperativa estudiantil (ficticia)' },
          purchaseDate: { value: '2026-11-25' },
          total: { value: '62.15' },
          currency: { value: 'USD' },
        },
        policyVersions: [{ resourceId: 'r-libros', version: 1 }],
        evidence: [{ id: 'ev-c1', requirementId: 'ev-recibo', origin: 'synthetic-sample', fileName: 'foto-recibo-ejemplo.png', mimeType: 'image/png', sizeBytes: 1_300_000, checksum: 'sim-cam-1', pages: 1, extraction: 'manual_entry' }],
        reviews: [],
      },
    ],
  },
];

// ---------------------------------------------------------------- mentoring

export const mentorCalls: MentorCall[] = [
  { id: 'mc-2026-2', title: 'Mentorías 2026-2', topics: ['Investigación', 'Prácticas', 'Empleo', 'Entrevistas'], closesOn: '2026-08-31', state: 'closed', createdAt: t('2026-08-01T15:00:00Z'), createdBy: 'p-carmen' },
  { id: 'mc-2027-1', title: 'Mentorías 2027-1', topics: ['Prácticas', 'Investigación', 'Postulación a becas', 'Adaptación', 'Empleo'], closesOn: '2026-12-20', state: 'open', createdAt: t('2026-11-25T15:00:00Z'), createdBy: 'p-carmen' },
];

export const mentorSignups: MentorSignup[] = [
  { id: 'ms-diego', callId: 'mc-2026-2', personId: 'p-diego', topics: ['Investigación'], maxMentees: 1, note: '', createdAt: t('2026-08-10T15:00:00Z') },
  { id: 'ms-lucia', callId: 'mc-2026-2', personId: 'p-lucia', topics: ['Prácticas', 'Entrevistas'], maxMentees: 2, note: '', createdAt: t('2026-08-11T15:00:00Z') },
  { id: 'ms-mateo', callId: 'mc-2026-2', personId: 'p-mateo', topics: ['Empleo', 'Entrevistas'], maxMentees: 2, note: '', createdAt: t('2026-08-12T15:00:00Z') },
  { id: 'ms-ana', callId: 'mc-2027-1', personId: 'p-ana', topics: ['Postulación a becas'], maxMentees: 2, note: 'Puedo revisar ensayos.', createdAt: t('2026-11-28T15:00:00Z') },
  { id: 'ms-sofia', callId: 'mc-2027-1', personId: 'p-sofia', topics: ['Adaptación'], maxMentees: 1, note: '', createdAt: t('2026-11-29T15:00:00Z') },
];

export const mentorPairs: MentorPair[] = [
  // Valeria is a mentee twice while she can still sign up as a mentor in the open call.
  { id: 'pair-1', callId: 'mc-2026-2', mentorId: 'p-diego', menteeId: 'p-valeria', topic: 'Investigación', assignedAt: t('2026-09-05T15:00:00Z'), assignedBy: 'p-carmen' },
  { id: 'pair-2', callId: 'mc-2026-2', mentorId: 'p-lucia', menteeId: 'p-valeria', topic: 'Prácticas', assignedAt: t('2026-09-05T15:00:00Z'), assignedBy: 'p-carmen' },
  { id: 'pair-3', callId: 'mc-2026-2', mentorId: 'p-mateo', menteeId: 'p-renato', topic: 'Empleo', assignedAt: t('2026-09-05T15:00:00Z'), assignedBy: 'p-carmen' },
  { id: 'pair-4', callId: 'mc-2026-2', mentorId: 'p-mateo', menteeId: 'p-camila', topic: 'Entrevistas', assignedAt: t('2026-09-05T15:00:00Z'), assignedBy: 'p-carmen' },
];

/** Prototype control: how each person answers a meeting proposal. */
export const simulatedMeetingReplies: Record<string, 'accept' | 'decline'> = {
  'p-lucia': 'accept',
  'p-diego': 'accept',
  'p-ana': 'decline',
  'p-mateo': 'accept',
  'p-sofia': 'accept',
};

export const meetingRequests: MeetingRequest[] = [
  { id: 'mt-1', organizerId: 'p-valeria', participantIds: ['p-valeria', 'p-diego'], title: 'Mentoría: investigación', durationMinutes: 30, bufferMinutes: 10, range: { start: at('2026-12-03', '00:00', NY), end: at('2026-12-05', '00:00', NY) }, proposedSlot: { start: at('2026-12-04', '13:00', NY), end: at('2026-12-04', '13:30', NY) }, state: 'confirmed', createdAt: t('2026-11-12T15:00:00Z'), pairId: 'pair-1' },
];

// ---------------------------------------------------------------- availability (synthetic free/busy)

const weekdays: WorkingWindow['weekdays'] = [1, 2, 3, 4, 5];
const win = (from: string, to: string): WorkingWindow => {
  const [fh, fm] = from.split(':').map(Number);
  const [th, tm] = to.split(':').map(Number);
  return { weekdays, startMinute: fh * 60 + fm, endMinute: th * 60 + tm };
};
const iv = (date: string, from: string, to: string, tz: string): Interval => ({ start: at(date, from, tz), end: at(date, to, tz) });
const wholeMonth: Interval = { start: Date.parse('2026-11-25T00:00:00Z'), end: Date.parse('2027-01-10T00:00:00Z') };

export function buildAvailability(now: number): AvailabilityProfile[] {
  const fresh = now - 10 * 60_000;
  return [
    {
      personId: 'p-valeria',
      workingWindows: [win('09:00', '18:00')],
      sharesForMeetings: true,
      manualFree: [],
      sources: [
        {
          id: 'val-personal', label: 'Cuenta personal (datos simulados)', status: 'connected', coverage: [wholeMonth], retrievedAt: fresh,
          busy: [iv('2026-12-07', '10:00', '11:00', NY), iv('2026-12-08', '13:00', '14:00', NY), iv('2026-12-09', '09:00', '12:00', NY)],
        },
        {
          id: 'val-uni', label: 'Cuenta universitaria (datos simulados)', status: 'connected', coverage: [wholeMonth], retrievedAt: fresh,
          busy: [iv('2026-12-07', '10:30', '12:00', NY), iv('2026-12-08', '09:00', '10:00', NY), iv('2026-12-10', '09:00', '13:00', NY), iv('2026-12-11', '14:00', '18:00', NY)],
        },
      ],
    },
    {
      personId: 'p-lucia',
      workingWindows: [win('09:00', '19:00')],
      sharesForMeetings: true,
      manualFree: [],
      sources: [
        {
          // Partial coverage: only Mon–Wed of the default week is known.
          id: 'lucia-cal', label: 'Calendario (datos simulados)', status: 'connected', retrievedAt: fresh,
          coverage: [{ start: at('2026-12-07', '00:00', MAD), end: at('2026-12-10', '00:00', MAD) }],
          busy: [iv('2026-12-07', '15:00', '17:00', MAD), iv('2026-12-08', '14:00', '16:00', MAD)],
        },
      ],
    },
    {
      personId: 'p-diego',
      workingWindows: [win('08:00', '17:00')],
      sharesForMeetings: false, // must explicitly consent for each meeting
      manualFree: [iv('2026-12-09', '09:00', '11:00', LA), iv('2026-12-10', '10:00', '12:00', LA)],
      sources: [{ id: 'diego-uni', label: 'Cuenta universitaria (desconectada)', status: 'disconnected', coverage: [], busy: [], retrievedAt: now - 9 * 86_400_000 }],
    },
    {
      personId: 'p-ana',
      workingWindows: [win('09:00', '18:00')],
      sharesForMeetings: true,
      // No calendar at all: only declared manual availability.
      manualFree: [iv('2026-12-08', '15:00', '17:00', LIMA), iv('2026-12-10', '15:00', '17:00', LIMA)],
      sources: [],
    },
    {
      personId: 'p-mateo',
      workingWindows: [win('09:00', '18:00')],
      sharesForMeetings: true,
      manualFree: [],
      sources: [{ id: 'mateo-cal', label: 'Calendario (datos simulados, desactualizados)', status: 'connected', coverage: [wholeMonth], busy: [], retrievedAt: now - 3 * 86_400_000 }],
    },
    {
      personId: 'p-sofia',
      workingWindows: [win('09:00', '18:00')],
      sharesForMeetings: true,
      manualFree: [],
      sources: [{ id: 'sofia-cal', label: 'Calendario (datos simulados)', status: 'connected', coverage: [wholeMonth], busy: [iv('2026-12-08', '10:00', '12:00', TYO)], retrievedAt: fresh }],
    },
  ];
}

export const OPPORTUNITY_TAGS = ['Voluntariado', 'Eventos', 'Mentoría', 'Talleres', 'Postulantes'];

export const opportunities: Opportunity[] = [
  {
    id: 'op-feria', title: 'Voluntarios para la feria de postulación 2027', tags: ['Voluntariado', 'Eventos'],
    description: 'Acompaña a postulantes en la feria: resolver dudas, guiar por los stands y compartir tu experiencia (sintético).',
    happensOn: '2027-01-16', closesOn: '2026-12-15', capacity: 8, state: 'open', createdAt: t('2026-11-26T15:00:00Z'), createdBy: 'p-carmen',
    question: '¿En qué horario puedes ayudar?',
  },
  {
    id: 'op-panel', title: 'Panel: vida universitaria en EE. UU.', tags: ['Eventos'],
    description: 'Comparte en un panel virtual cómo fue tu primer año. 45 minutos, con moderación del equipo (sintético).',
    happensOn: '2026-12-12', closesOn: '2026-12-09', capacity: 4, state: 'open', createdAt: t('2026-11-28T15:00:00Z'), createdBy: 'p-carmen',
  },
  {
    id: 'op-ensayos', title: 'Revisores de ensayos para postulantes', tags: ['Mentoría', 'Postulantes'],
    description: 'Lee y comenta dos ensayos de postulantes antes del cierre (sintético).',
    closesOn: '2026-12-20', capacity: 3, state: 'open', createdAt: t('2026-11-20T15:00:00Z'), createdBy: 'p-carmen',
  },
  {
    id: 'op-video', title: 'Video de bienvenida para la cohorte 2027', tags: ['Voluntariado'],
    description: 'Graba un saludo corto para la nueva cohorte (sintético).',
    closesOn: '2026-11-30', state: 'closed', createdAt: t('2026-11-01T15:00:00Z'), createdBy: 'p-carmen',
  },
];

export const opportunitySignups: OpportunitySignup[] = [
  { id: 'os-1', opportunityId: 'op-feria', personId: 'p-diego', answer: 'Mañanas', createdAt: t('2026-11-27T15:00:00Z') },
  { id: 'os-2', opportunityId: 'op-feria', personId: 'p-ana', answer: 'Todo el día', createdAt: t('2026-11-27T18:00:00Z') },
  { id: 'os-3', opportunityId: 'op-ensayos', personId: 'p-ana', createdAt: t('2026-11-21T15:00:00Z') },
  { id: 'os-4', opportunityId: 'op-ensayos', personId: 'p-lucia', createdAt: t('2026-11-22T15:00:00Z') },
  { id: 'os-5', opportunityId: 'op-ensayos', personId: 'p-mateo', createdAt: t('2026-11-23T15:00:00Z') },
  { id: 'os-6', opportunityId: 'op-video', personId: 'p-valeria', createdAt: t('2026-11-10T15:00:00Z') },
];

export const therapists: Therapist[] = [
  { id: 'th-1', name: 'Terapeuta A (ficticia)', bookingUrl: 'https://example.org/agenda/terapeuta-a', active: true },
  { id: 'th-2', name: 'Terapeuta B (ficticio)', bookingUrl: 'https://example.org/agenda/terapeuta-b', active: true },
];

export const therapistAssignments: TherapistAssignment[] = [
  { personId: 'p-valeria', therapistId: 'th-1', assignedAt: t('2026-08-20T15:00:00Z') },
  { personId: 'p-diego', therapistId: 'th-2', assignedAt: t('2026-08-20T15:00:00Z') },
];

export const communityItem = {
  title: 'Lucía ofrece mentorías sobre prácticas en tecnología',
  body: 'Tiene cupo para dos personas más este mes. Habla español e inglés.',
  link: '/comunidad?tema=Pr%C3%A1cticas',
};
