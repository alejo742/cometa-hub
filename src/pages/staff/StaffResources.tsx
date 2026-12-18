import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { simulateLatency, useApp, useAppState } from '../../app/AppContext';
import type { Resource, ResourceDraft } from '../../domain/types';
import { Button, Callout, EmptyState, Field, PageHead, Pill } from '../../ui/components';
import { Link2, Upload } from 'lucide-react';
import { api } from '../../data/api';

const AUDIENCES = ['Toda la comunidad', 'Toda la comunidad estudiantil', 'Becarios con beneficio de libros', 'Becarios con beneficio de viaje', 'Becarios en EE. UU.', 'Estudiantes en EE. UU.'];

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
      <EmptyState title="Recurso no encontrado" level="h1">
        <Link to="/staff">Volver</Link>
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
    setMsg({ tone: 'ok', text: 'Borrador guardado.' });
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
    setMsg({ tone: 'ok', text: `Versión ${res.value.version} publicada.` });
    announce(`Versión ${res.value.version} publicada.`);
    set({ changeNote: '' });
  }

  const current = r?.versions.at(-1);
  const usedIn = r ? s.requestDefinitions.filter((x) => x.resourceIds.includes(r.id)) : [];

  return (
    <div className="stack">
      <PageHead
        title={d.title || 'Nuevo recurso'}
        meta={
          !isNew && (
            <>
              <span>Publicada v{current?.version ?? '—'}</span>
              {r?.draft && <Pill tone="action">Borrador</Pill>}
            </>
          )
        }
      />
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void publish();
        }}
      >
        <Field id="rt" label="Título">
          <input id="rt" className="input" value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field id="rs" label="Resumen">
          <input id="rs" className="input" value={d.summary} onChange={(e) => set({ summary: e.target.value })} />
        </Field>
        <Field id="rb" label="Contenido">
          <textarea id="rb" className="textarea" style={{ minHeight: 200 }} value={d.body} onChange={(e) => set({ body: e.target.value })} />
        </Field>
        <div className="field-grid">
          <Field id="ro" label="Responsable">
            <input id="ro" className="input" value={d.owner} onChange={(e) => set({ owner: e.target.value })} />
          </Field>
          <Field id="rr" label="Revisar antes de">
            <input id="rr" className="input" type="date" value={d.reviewBy} onChange={(e) => set({ reviewBy: e.target.value })} />
          </Field>
          <Field id="rtp" label="Temas (separados por comas)">
            <input id="rtp" className="input" value={topicsText} onChange={(e) => setTopicsText(e.target.value)} />
          </Field>
          <Field id="ru" label="Enlace externo">
            <input id="ru" className="input" type="url" value={d.externalUrl ?? ''} onChange={(e) => set({ externalUrl: e.target.value })} />
          </Field>
        </div>
        <fieldset>
          <legend className="field-title">Audiencia</legend>
          <div className="choice-grid">
            {AUDIENCES.map((a) => (
              <label key={a} className="checkbox-row">
                <input type="checkbox" checked={d.audiences.includes(a)} onChange={(e) => set({ audiences: e.target.checked ? [...d.audiences, a] : d.audiences.filter((x) => x !== a) })} />
                {a}
              </label>
            ))}
          </div>
        </fieldset>
        <Field id="rn" label="Qué cambió">
          <input id="rn" className="input" value={d.changeNote} onChange={(e) => set({ changeNote: e.target.value })} />
        </Field>
        {msg && <Callout tone={msg.tone}>{msg.text}</Callout>}
        <div className="row">
          <Button kind="primary" type="submit" loading={busy === 'publish'} disabled={!!busy}>
            <Upload size={18} aria-hidden="true" /> Publicar versión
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

      {r && r.versions.length > 0 && (
        <section className="stack history" aria-labelledby="attach">
          <h2 id="attach" className="field-title">
            Vincular a una solicitud
          </h2>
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
                if (res.ok) announce('Recurso vinculado.');
                setAttachTo('');
              }}
            >
              <Link2 size={18} aria-hidden="true" /> Vincular
            </Button>
          </div>
          {usedIn.length > 0 && <p className="small muted">Vinculado a: {usedIn.map((x) => x.title).join(', ')}</p>}
        </section>
      )}

      {r && r.versions.length > 0 && (
        <details className="history">
          <summary>Versiones ({r.versions.length})</summary>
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
        </details>
      )}
    </div>
  );
}
