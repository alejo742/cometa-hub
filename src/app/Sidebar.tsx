import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAppState, type Role } from './AppContext';
import { ME } from '../data/fixtures';
import { assignmentsAwaitingStaff, personName } from '../data/selectors';
import { STATE_TONE, isAwaitingMember, isAwaitingStaff } from '../domain/requests';
import type { AppState } from '../data/repository';
import { todayIso } from '../data/clock';
import {
  BookOpen,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  FileText,
  FileUp,
  GraduationCap,
  HandHeart,
  Hourglass,
  House,
  Inbox,
  Library,
  ListChecks,
  Megaphone,
  Plus,
  ScrollText,
  School,
  Search,
  Tags,
  UserRound,
  Users,
  Wallet,
  HandCoins,
  HandHelping,
  LayoutGrid,
  HeartHandshake,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  /** Small status dot: action (needs you), waiting, done, neutral. */
  tone?: 'action' | 'waiting' | 'done' | 'neutral';
  count?: number;
  icon?: LucideIcon;
}
export interface NavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Route prefixes that belong to this group (opens it when active). */
  match: string[];
  items: NavItem[];
}

const short = (t: string) => t.replace(/ · .*$/, '');

export function memberNav(s: AppState): { home: NavItem; groups: NavGroup[]; extras: NavItem[] } {
  // Unstarted on-demand items (e.g. a receipt never begun) aren't listed; "Subir…" starts one.
  const mine = s.assignments.filter((a) => a.personId === ME && !(a.onDemand && a.state === 'assigned' && !s.submissions.some((x) => x.assignmentId === a.id)));
  const labelFor = (a: (typeof mine)[number]) => {
    const title = short(s.requestDefinitions.find((d) => d.id === a.requestId)?.title ?? 'Gestión');
    if (!a.onDemand) return title;
    const sub = s.submissions.find((x) => x.assignmentId === a.id);
    const merchant = (sub?.revisions.at(-1)?.values ?? sub?.draft?.values)?.merchant?.value;
    return merchant ? `${title} · ${merchant}` : title;
  };
  const order = (st: string) => (isAwaitingMember(st as never) ? 0 : isAwaitingStaff(st as never) ? 1 : 2);
  const sorted = [...mine].sort((a, b) => order(a.state) - order(b.state) || a.dueAt - b.dueAt);
  const pendingCv = s.cvReviewStarted ? s.cvProposals.filter((c) => c.state === 'pending').length : 0;
  const resources = s.resources.filter((r) => !r.archived && r.versions.length > 0);
  // On-demand requests the member can start (they hold an award for its benefit).
  const openCall = s.mentorCalls.find((c) => c.state === 'open');
  const callPending = !!openCall && !s.mentorSignups.some((x) => x.callId === openCall.id && x.personId === ME);
  const startable = s.requestDefinitions.filter((d) => d.onDemand && (!d.benefitId || s.awards.some((aw) => aw.personId === ME && aw.benefitId === d.benefitId)));
  return {
    home: { to: '/', label: 'Lo siguiente', icon: House, count: mine.filter((a) => isAwaitingMember(a.state)).length },
    groups: [
      {
        id: 'gestiones',
        label: 'Gestiones',
        icon: FileText,
        match: ['/gestiones'],
        items: [
          ...sorted.map((a) => ({
            to: `/gestiones/${a.id}`,
            label: labelFor(a),
            tone: STATE_TONE[a.state],
          })),
          ...startable.map((d) => ({ to: `/gestiones/nuevo/${d.id}`, label: `Subir ${d.title.toLowerCase()}`, icon: Plus })),
        ],
      },
      {
        id: 'trayectoria',
        label: 'Trayectoria',
        icon: GraduationCap,
        match: ['/trayectoria'],
        items: [
          { to: '/trayectoria/sobre-ti', label: 'Sobre ti', icon: UserRound },
          { to: '/trayectoria/educacion', label: 'Educación', icon: School },
          { to: '/trayectoria/experiencia', label: 'Experiencia', icon: Briefcase },
          { to: '/trayectoria/cv', label: 'Cambios del CV', icon: FileUp, count: pendingCv || undefined },
          { to: '/trayectoria/reporte', label: 'Reporte 2026-2', icon: CalendarCheck },
        ],
      },
      {
        id: 'comunidad',
        label: 'Comunidad',
        icon: Users,
        match: ['/comunidad'],
        items: [
          { to: '/comunidad', label: 'Mis mentorías', icon: HandHeart },
          { to: '/comunidad/convocatoria', label: 'Convocatoria', icon: Megaphone, count: callPending ? 1 : undefined },
          { to: '/comunidad/reunion', label: 'Agendar reunión', icon: CalendarClock },
        ],
      },
      {
        id: 'oportunidades',
        label: 'Oportunidades',
        icon: HandHelping,
        match: ['/oportunidades'],
        items: [
          { to: '/oportunidades', label: 'Todas', icon: LayoutGrid },
          ...s.opportunities
            .filter((o) => o.state === 'open' && !(o.closesOn && o.closesOn < todayIso()))
            .map((o) => ({ to: `/oportunidades/${o.id}`, label: o.title, tone: s.opportunitySignups.some((x) => x.opportunityId === o.id && x.personId === ME) ? ('done' as const) : ('neutral' as const) })),
        ],
      },
      {
        id: 'recursos',
        label: 'Recursos',
        icon: BookOpen,
        match: ['/recursos'],
        items: [{ to: '/recursos', label: 'Buscar', icon: Search }, ...resources.map((r) => ({ to: `/recursos/${r.id}`, label: r.versions.at(-1)!.title, icon: ScrollText }))],
      },
    ],
    extras: [{ to: '/bienestar', label: 'Bienestar', icon: HeartHandshake }],
  };
}

export function staffNav(s: AppState): { home: NavItem; groups: NavGroup[]; extras: NavItem[] } {
  const queue = assignmentsAwaitingStaff(s);
  return {
    home: { to: '/staff', label: 'Por revisar', icon: Inbox, count: queue.length },
    groups: [
      {
        id: 'revision',
        label: 'Revisión',
        icon: ClipboardList,
        match: ['/staff/revision', '/staff/esperando'],
        items: [
          ...queue.map((a) => ({
            to: `/staff/revision/${a.id}`,
            label: `${personName(s, a.personId)} · ${short(s.requestDefinitions.find((d) => d.id === a.requestId)?.title ?? '')}`,
            tone: 'waiting' as const,
          })),
          { to: '/staff/esperando', label: 'Esperando a miembros', icon: Hourglass },
        ],
      },
      {
        id: 'solicitudes',
        label: 'Solicitudes',
        icon: ListChecks,
        match: ['/staff/solicitudes'],
        items: [
          ...s.requestDefinitions.map((d) => ({ to: `/staff/solicitudes/${d.id}`, label: short(d.title), icon: FileText })),
          { to: '/staff/solicitudes/nueva', label: 'Nueva solicitud', icon: Plus },
        ],
      },
      {
        id: 'oportunidades-staff',
        label: 'Oportunidades',
        icon: HandHelping,
        match: ['/staff/oportunidades'],
        items: [
          ...s.opportunities.map((o) => ({ to: `/staff/oportunidades/${o.id}`, label: o.title, tone: o.state === 'open' ? ('action' as const) : ('neutral' as const) })),
          { to: '/staff/oportunidades/nueva', label: 'Nueva oportunidad', icon: Plus },
        ],
      },
      {
        id: 'mentorias',
        label: 'Mentorías',
        icon: HandHeart,
        match: ['/staff/mentorias'],
        items: [
          ...s.mentorCalls.map((c) => ({ to: `/staff/mentorias/${c.id}`, label: c.title, icon: Megaphone, count: c.state === 'open' ? s.mentorSignups.filter((x) => x.callId === c.id).length || undefined : undefined })),
          { to: '/staff/mentorias/nueva', label: 'Nueva convocatoria', icon: Plus },
        ],
      },
      {
        id: 'bienestar',
        label: 'Bienestar',
        icon: HeartHandshake,
        match: ['/staff/bienestar'],
        items: [
          { to: '/staff/bienestar', label: 'Asignaciones', icon: Users },
          { to: '/staff/bienestar/terapeutas', label: 'Terapeutas', icon: UserRound },
        ],
      },
      {
        id: 'beneficios',
        label: 'Beneficios',
        icon: Wallet,
        match: ['/staff/beneficios'],
        items: [
          { to: '/staff/beneficios/asignaciones', label: 'Asignaciones', icon: UserRound },
          { to: '/staff/beneficios/categorias', label: 'Categorías', icon: Tags },
          { to: '/staff/beneficios/pago', label: 'Registrar un pago', icon: HandCoins },
          { to: '/staff/beneficios/asignar', label: 'Asignar a una persona', icon: Plus },
          { to: '/staff/beneficios/nueva', label: 'Nueva categoría', icon: Plus },
        ],
      },
      {
        id: 'recursos-staff',
        label: 'Recursos',
        icon: Library,
        match: ['/staff/recursos'],
        items: [
          ...s.resources.map((r) => ({ to: `/staff/recursos/${r.id}`, label: r.draft?.title || r.versions.at(-1)?.title || 'Sin título', icon: ScrollText })),
          { to: '/staff/recursos/nuevo', label: 'Nuevo recurso', icon: Plus },
        ],
      },
    ],
    extras: [],
  };
}

function Dot({ tone }: { tone?: NavItem['tone'] }) {
  if (!tone) return null;
  return <span className="side-dot" data-tone={tone} aria-hidden="true" />;
}

function ItemLink({ item, current }: { item: NavItem; current: boolean }) {
  return (
    <Link to={item.to} className="side-link" aria-current={current ? 'page' : undefined}>
      {item.icon ? <item.icon className="side-icon" size={18} strokeWidth={2} aria-hidden="true" /> : <Dot tone={item.tone} />}
      <span className="side-label">{item.label}</span>
      {item.count ? <span className="side-count">{item.count}</span> : null}
    </Link>
  );
}

function Group({ group, pathname, open, onToggle }: { group: NavGroup; pathname: string; open: boolean; onToggle: () => void }) {
  const id = `group-${group.id}`;
  const attention = group.items.filter((i) => i.tone === 'action').length;
  return (
    <li className="side-group" data-open={open || undefined}>
      <button type="button" className="side-group-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <group.icon className="side-icon" size={18} strokeWidth={2} aria-hidden="true" />
        <span className="side-group-label">{group.label}</span>
        {!open && attention > 0 && <span className="side-count">{attention}</span>}
        <ChevronDown className="side-chevron" size={16} aria-hidden="true" />
      </button>
      <ul id={id} className="side-items" hidden={!open}>
        {group.items.map((i) => (
          <li key={i.to}>
            <ItemLink item={i} current={pathname === i.to} />
          </li>
        ))}
      </ul>
    </li>
  );
}

export function Sidebar({ role, footer }: { role: Role; footer: ReactNode }) {
  const s = useAppState();
  const { pathname } = useLocation();
  const nav = role === 'staff' ? staffNav(s) : memberNav(s);
  const activeGroup = nav.groups.find((g) => g.items.some((i) => i.to === pathname) || g.match.some((m) => pathname.startsWith(m)));
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // The group holding the current page is always open when you arrive at it.
  useEffect(() => {
    if (activeGroup) setOpen((o) => (o[activeGroup.id] ? o : { ...o, [activeGroup.id]: true }));
  }, [activeGroup?.id, pathname]);

  return (
    <nav className="side-nav" aria-label="Principal">
      <ul className="side-list">
        <li>
          <ItemLink item={nav.home} current={pathname === nav.home.to} />
        </li>
        {nav.groups.map((g) => (
          <Group key={g.id} group={g} pathname={pathname} open={!!open[g.id]} onToggle={() => setOpen((o) => ({ ...o, [g.id]: !o[g.id] }))} />
        ))}
        {nav.extras.map((i) => (
          <li key={i.to} className="side-extra">
            <ItemLink item={i} current={pathname === i.to} />
          </li>
        ))}
      </ul>
      <div className="side-footer">{footer}</div>
    </nav>
  );
}
