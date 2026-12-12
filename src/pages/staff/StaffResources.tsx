import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { simulateLatency, useApp, useAppState } from '../../app/AppContext';
import type { Resource, ResourceDraft } from '../../domain/types';
import { Button, Callout, EmptyState, Field, PageHead, Pill } from '../../ui/components';
import { api } from '../../data/api';

const today = () => new Date().toISOString().slice(0, 10);
const AUDIENCES = ['Toda la comunidad', 'Toda la comunidad estudiantil', 'Becarios con beneficio de libros', 'Becarios con beneficio de viaje', 'Becarios en EE. UU.', 'Estudiantes en EE. UU.'];

export function StaffResourcesList() {
  const s = useAppState();
  return (
    <div className="stack-lg">
      <PageHead eyebrow="Staff · recursos" title="Mantener recursos" lede="Cada recurso tiene responsable, audiencia y fecha de revisión. Publicar crea una versión nueva; las anteriores se conservan.">
        <Link to="/staff/recursos/nuevo" className="btn btn-primary">
          Nuevo recurso
        </Link>
      </PageHead>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla (desplázate si no cabe)">
        <table className="compact">
          <caption className="sr-only">Recursos</caption>
          <thead>
            <tr>
              <th scope="col">Recurso</th>
              <th scope="col">Responsable</th>
              <th scope="col">Audiencia</th>
              <th scope="col">Versión</th>
              <th scope="col">Revisión</th>
              <th scope="col">Vinculado a</th>
              <th scope="col">
                <span className="sr-only">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {s.resources.map((r) => {
              const v = r.versions.at(-1);
              const title = r.draft?.title ?? v?.title;
              const usedIn = s.requestDefinitions.filter((d) => d.resourceIds.includes(r.id));
              const overdue = v && v.reviewBy < today();
              return (
                <tr key={r.id}>
                  <td>
                    <strong>{title}</strong>
                    {r.restricted && (
                      <>
                        {' '}
                        <Pill tone="neutral">Reservado</Pill>
                      </>
                    )}
                  </td>
                  <td>{v?.owner ?? r.draft?.owner}</td>
                  <td className="small">{(v?.audiences ?? r.draft?.audiences ?? []).join(', ')}</td>
                  <td>
                    {v ? `v${v.version}` : '—'} {r.draft && <Pill tone="action">Borrador</Pill>}
                  </td>
                  <td>
                    {v?.reviewBy ?? r.draft?.reviewBy} {overdue && <Pill tone="warn">Vencida</Pill>}
                  </td>
                  <td className="small">{usedIn.map((d) => d.title).join(', ') || '—'}</td>
                  <td>
                    <Link to={`/staff/recursos/${r.id}`} className="btn btn-small">
                      Editar
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function draftFrom(r?: Resource): Omit<ResourceDraft, 'updatedAt' | 'basedOnVersion'> {
  const src = r?.draft ?? r?.versions.at(-1);
  return {
    title: src?.title ?? '',
    summary: src?.summary ?? '',
    body: src?.body ?? '',
    owner: src?.owner ?? '',
    audiences: src?.audiences ?? [],
    topics: src?.topics ?? [],
    reviewBy: src?.reviewBy ?? '',
    externalUrl: src?.externalUrl ?? '',
    changeNote: r?.draft?.changeNote ?? '',
  };
}

export function StaffResourceEditor() {
  const { resourceId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const navigate = useNavigate();
  const isNew = resourceId === 'nuevo';
  const r = isNew ? undefined : s.resources.find((x) => x.id === resourceId);
  const [d, setD] = useState(() => draftFrom(r));
  const [topicsText, setTopicsText] = useState(d.topics.join(', '));
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [attachTo, setAttachTo] = useState('');

  if (!isNew && !r)
    return (
      <EmptyState title="Recurso no encontrado">
        <Link to="/staff/recursos">Volver</Link>
      </EmptyState>
    );
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }));
  const payload = () => ({ ...d, topics: topicsText.split(',').map((t) => t.trim()).filter(Boolean), externalUrl: d.externalUrl?.trim() || undefined });

  async function save(): Promise<string | null> {
    setBusy('save');
    await simulateLatency(300);
    const res = await api.saveResourceDraft(r?.id ?? null, payload());
    setBusy(null);
    if (!res.ok) {
      setMsg({ tone: 'error', text: res.error });
      return null;
    }
    setMsg({ tone: 'ok', text: 'Borrador guardado. Los miembros siguen viendo la versión publicada.' });
    announce('Borrador guardado.');
    if (isNew) navigate(`/staff/recursos/${res.value.id}`, { replace: true });
    return res.value.id;
  }

  async function publish() {
    const id = await save();
    if (!id) return;
    setBusy('publish');
    await simulateLatency(300);
    const res = await api.publishResource(id);
    setBusy(null);
    if (!res.ok) return setMsg({ tone: 'error', text: res.error });
    setMsg({ tone: 'ok', text: `Publicada la versión ${res.value.version}. Las anteriores se conservan.` });
    announce(`Versión ${res.value.version} publicada.`);
    set({ changeNote: '' });
  }

  const current = r?.versions.at(-1);
  const usedIn = r ? s.requestDefinitions.filter((x) => x.resourceIds.includes(r.id)) : [];

  return (
    <div className="stack-lg">
      <p className="small">
        <Link to="/staff/recursos">← Recursos</Link>
      </p>
      <PageHead eyebrow={isNew ? 'Nuevo recurso' : `Editando · publicada v${current?.version ?? '—'}`} title={d.title || 'Sin título'} />
      <div className="staff-layout">
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <Field id="rt" label="Título">
            <input id="rt" className="input" value={d.title} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field id="rs" label="Resumen (aparece en búsquedas)">
            <input id="rs" className="input" value={d.summary} onChange={(e) => set({ summary: e.target.value })} />
          </Field>
          <Field id="rb" label="Contenido" hint="Separa párrafos con una línea en blanco.">
            <textarea id="rb" className="textarea" style={{ minHeight: 200 }} value={d.body} onChange={(e) => set({ body: e.target.value })} />
          </Field>
          <div className="grid-2">
            <Field id="ro" label="Responsable">
              <input id="ro" className="input" value={d.owner} onChange={(e) => set({ owner: e.target.value })} />
            </Field>
            <Field id="rr" label="Revisar antes de">
              <input id="rr" className="input" type="date" value={d.reviewBy} onChange={(e) => set({ reviewBy: e.target.value })} />
            </Field>
            <Field id="rtp" label="Temas" hint="Separados por comas">
              <input id="rtp" className="input" value={topicsText} onChange={(e) => setTopicsText(e.target.value)} />
            </Field>
            <Field id="ru" label="Enlace externo (opcional)" hint="Abrirlo nunca completa una gestión.">
              <input id="ru" className="input" type="url" value={d.externalUrl ?? ''} onChange={(e) => set({ externalUrl: e.target.value })} />
            </Field>
          </div>
          <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 700 }}>Audiencia</legend>
            <div className="grid-2" style={{ gap: 0 }}>
              {AUDIENCES.map((a) => (
                <label key={a} className="checkbox-row small">
                  <input type="checkbox" checked={d.audiences.includes(a)} onChange={(e) => set({ audiences: e.target.checked ? [...d.audiences, a] : d.audiences.filter((x) => x !== a) })} />
                  {a}
                </label>
              ))}
            </div>
          </fieldset>
          <Field id="rn" label="Nota de cambio (obligatoria para publicar)">
            <input id="rn" className="input" value={d.changeNote} onChange={(e) => set({ changeNote: e.target.value })} placeholder="Ej.: aclara qué hacer con recibos mixtos" />
          </Field>
          {msg && <Callout tone={msg.tone}>{msg.text}</Callout>}
          <div className="row">
            <Button kind="primary" type="submit" loading={busy === 'publish'} disabled={!!busy}>
              Publicar versión
            </Button>
            <Button onClick={() => void save()} loading={busy === 'save'} disabled={!!busy}>
              Guardar borrador
            </Button>
            {r?.draft && (
              <Button
                kind="ghost"
                onClick={async () => {
                  await api.discardResourceDraft(r.id);
                  setD(draftFrom({ ...r, draft: undefined }));
                  setMsg({ tone: 'ok', text: 'Borrador descartado.' });
                }}
              >
                Descartar borrador
              </Button>
            )}
          </div>
        </form>

        <div className="stack">
          <section className="member-preview stack" aria-label="Vista previa para miembros">
            <p className="eyebrow">Vista previa del borrador</p>
            <h2 style={{ fontSize: '1.4rem' }}>{d.title || 'Sin título'}</h2>
            <p className="small">{d.summary}</p>
            {d.body.split('\n\n').map((p, i) => (
              <p key={i} className="small" style={{ whiteSpace: 'pre-line' }}>
                {p}
              </p>
            ))}
            <p className="small muted">
              {d.owner || 'Sin responsable'} · {d.audiences.join(', ') || 'sin audiencia'} · revisión {d.reviewBy || '—'}
            </p>
          </section>

          {r && r.versions.length > 0 && (
            <section className="card stack" aria-labelledby="attach">
              <h2 id="attach" className="section-title">
                Vincular a una solicitud
              </h2>
              <p className="small">Los miembros verán la versión publicada más reciente junto a la solicitud, y su envío guardará qué versión vieron.</p>
              <div className="row">
                <select className="select" aria-label="Solicitud" value={attachTo} onChange={(e) => setAttachTo(e.target.value)} style={{ flex: 1, minWidth: 200 }}>
                  <option value="">Elige una solicitud…</option>
                  {s.requestDefinitions
                    .filter((x) => !x.resourceIds.includes(r.id))
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                </select>
                <Button
                  disabled={!attachTo}
                  onClick={async () => {
                    const res = await api.attachResource(attachTo, r.id);
                    setMsg(res.ok ? { tone: 'ok', text: `Vinculado a «${res.value.title}».` } : { tone: 'error', text: res.error });
                    if (res.ok) announce('Recurso vinculado a la solicitud.');
                    setAttachTo('');
                  }}
                >
                  Vincular
                </Button>
              </div>
              {usedIn.length > 0 && <p className="small">Vinculado a: {usedIn.map((x) => x.title).join(', ')}</p>}
            </section>
          )}

          {r && r.versions.length > 0 && (
            <section className="card stack" aria-labelledby="versions">
              <h2 id="versions" className="section-title">
                Versiones
              </h2>
              <ol className="timeline">
                {[...r.versions].reverse().map((v) => (
                  <li key={v.version}>
                    <strong>v{v.version}</strong> · {v.changeNote}
                    <p className="small muted">
                      {v.owner} · revisión {v.reviewBy}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
