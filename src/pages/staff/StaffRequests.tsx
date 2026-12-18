import { useState } from 'react';
import { useApp, useAppState } from '../../app/AppContext';
import { at } from '../../data/fixtures';
import { Link, useParams } from 'react-router-dom';
import { personName } from '../../data/selectors';
import type { RequestKind } from '../../domain/types';
import { Button, Callout, EmptyState, Field, PageHead, StatePill } from '../../ui/components';
import { api } from '../../data/api';

const KIND_LABEL: Record<RequestKind, string> = {
  evidence: 'Evidencia / comprobante',
  response: 'Respuesta sí/no',
  conditional_document: 'Documento condicional',
  profile_update: 'Actualización de trayectoria',
};

export function StaffNewRequest() {
  const s = useAppState();
  const { announce } = useApp();
  const members = s.people.filter((p) => p.lifecycle !== 'staff');
  const [form, setForm] = useState({
    title: '',
    kind: 'evidence' as RequestKind,
    description: '',
    benefitId: '',
    attendanceRequired: false,
    completionRule: 'staff_verified' as 'staff_verified' | 'self_reported',
    allowNotApplicable: false,
    due: '2026-12-31',
    resourceIds: [] as string[],
    assignees: [] as string[],
  });
  const [error, setError] = useState('');
  const [created, setCreated] = useState('');
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));
  const published = s.resources.filter((r) => r.versions.length > 0 && !r.archived);

  return (
    <div className="stack">
      <PageHead title="Nueva solicitud" />
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            const benefit = form.benefitId || undefined;
            const r = await api.createRequest(
              {
                title: form.title,
                kind: form.kind,
                description: form.description,
                benefitId: form.kind === 'evidence' ? benefit : undefined,
                responseRequired: true,
                attendanceRequired: form.kind === 'response' ? form.attendanceRequired : false,
                completionRule: form.kind === 'evidence' ? form.completionRule : 'self_reported',
                allowNotApplicable: form.allowNotApplicable,
                resourceIds: form.resourceIds,
                owner: 'Equipo (ficticio)',
                audienceNote: 'Asignación explícita',
                defaultDueAt: at(form.due, '23:59', 'America/Lima'),
              },
              form.assignees,
            );
            if (!r.ok) return setError(r.error);
            setCreated(r.value.title);
            announce(`Solicitud «${r.value.title}» creada y asignada a ${form.assignees.length} personas.`);
            set({ title: '', description: '', assignees: [], resourceIds: [] });
          }}
        >
          <div className="field-grid">
            <Field id="rt" label="Título">
              <input id="rt" className="input" value={form.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field id="rk" label="Tipo">
              <select id="rk" className="select" value={form.kind} onChange={(e) => set({ kind: e.target.value as RequestKind })}>
                {(['evidence', 'response', 'conditional_document'] as RequestKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
            {form.kind === 'evidence' && (
              <>
                <Field id="rb" label="Beneficio (opcional)">
                  <select id="rb" className="select" value={form.benefitId} onChange={(e) => set({ benefitId: e.target.value })}>
                    <option value="">Ninguno</option>
                    {s.benefitDefinitions
                      .filter((b) => b.evidence.length > 0)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field id="rc" label="Se completa">
                  <select id="rc" className="select" value={form.completionRule} onChange={(e) => set({ completionRule: e.target.value as 'staff_verified' })}>
                    <option value="staff_verified">Cuando staff verifica</option>
                    <option value="self_reported">Con confirmación del miembro</option>
                  </select>
                </Field>
              </>
            )}
            <Field id="rd" label="Vence">
              <input id="rd" className="input" type="date" value={form.due} onChange={(e) => set({ due: e.target.value })} />
            </Field>
          </div>
          <Field id="rdesc" label="Descripción para la persona">
            <textarea id="rdesc" className="textarea" value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          {form.kind === 'response' && (
            <label className="checkbox-row">
              <input type="checkbox" checked={form.attendanceRequired} onChange={(e) => set({ attendanceRequired: e.target.checked })} />
              Asistencia obligatoria
            </label>
          )}
          <label className="checkbox-row">
            <input type="checkbox" checked={form.allowNotApplicable} onChange={(e) => set({ allowNotApplicable: e.target.checked })} />
            Admite «No aplica»
          </label>
          <fieldset className="stack">
            <legend className="field-title">Asignar a</legend>
            <div className="choice-grid">
              {members.map((p) => (
                <label key={p.id} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.assignees.includes(p.id)}
                    onChange={(e) => set({ assignees: e.target.checked ? [...form.assignees, p.id] : form.assignees.filter((x) => x !== p.id) })}
                  />
                  {p.preferredName}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="stack">
            <legend className="field-title">Recursos</legend>
            <div className="choice-grid">
              {published.map((r) => (
                <label key={r.id} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.resourceIds.includes(r.id)}
                    onChange={(e) => set({ resourceIds: e.target.checked ? [...form.resourceIds, r.id] : form.resourceIds.filter((x) => x !== r.id) })}
                  />
                  {r.versions.at(-1)!.title}
                </label>
              ))}
            </div>
          </fieldset>
          {error && <Callout tone="error">{error}</Callout>}
          {created && <Callout tone="ok">Creada: «{created}».</Callout>}
          <div>
            <Button kind="primary" type="submit">
              Crear y asignar
            </Button>
          </div>
        </form>
    </div>
  );
}

export function StaffRequestDetail() {
  const { requestId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const d = s.requestDefinitions.find((x) => x.id === requestId);
  if (!d)
    return (
      <EmptyState title="Solicitud no encontrada" level="h1">
        <Link to="/staff">Volver</Link>
      </EmptyState>
    );
  const assigned = s.assignments.filter((a) => a.requestId === d.id);
  const resources = d.resourceIds.map((id) => s.resources.find((r) => r.id === id)).filter(Boolean);
  return (
    <div className="stack">
      <PageHead title={d.title} meta={<span>{KIND_LABEL[d.kind]}</span>} />
      <dl className="kv">
        <dt>Respuesta</dt>
        <dd>
          {d.responseRequired ? 'Obligatoria' : 'Opcional'}
          {d.kind === 'response' && ` · asistencia ${d.attendanceRequired ? 'obligatoria' : 'opcional'}`}
          {d.allowNotApplicable && ' · admite «No aplica»'}
        </dd>
        <dt>Se completa</dt>
        <dd>{d.completionRule === 'staff_verified' ? 'Al verificar' : 'Autodeclarado'}</dd>
        <dt>Responsable</dt>
        <dd>{d.owner}</dd>
      </dl>

      {!d.onDemand && <EditRequest key={d.id} requestId={d.id} />}

      <section className="stack" aria-labelledby="who">
        <h2 id="who" className="field-title">
          Personas ({assigned.length})
        </h2>
        <ul className="rows">
          {assigned.map((a) => (
            <li key={a.id} className="row-item" style={{ alignItems: 'center' }}>
              <span>{personName(s, a.personId)}</span>
              <StatePill state={a.state} />
            </li>
          ))}
        </ul>
      </section>

      <section className="stack" aria-labelledby="res">
        <h2 id="res" className="field-title">
          Recursos
        </h2>
        {resources.length === 0 ? (
          <p className="muted small">Ninguno</p>
        ) : (
          <ul className="rows">
            {resources.map((r) => (
              <li key={r!.id} className="row-item" style={{ alignItems: 'center' }}>
                <Link to={`/staff/recursos/${r!.id}`}>{r!.versions.at(-1)?.title}</Link>
                <button
                  className="link-button"
                  onClick={async () => {
                    const res = await api.detachResource(d.id, r!.id);
                    announce(res.ok ? 'Recurso desvinculado.' : res.error);
                  }}
                  aria-label={`quitar «${r!.versions.at(-1)?.title ?? 'recurso'}» de esta solicitud`}
                >
                  quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Change the deadline (open assignments follow) and add people. Nothing already submitted changes. */
function EditRequest({ requestId }: { requestId: string }) {
  const s = useAppState();
  const { announce } = useApp();
  const d = s.requestDefinitions.find((x) => x.id === requestId)!;
  const isoDue = new Date(d.defaultDueAt).toISOString().slice(0, 10);
  const [due, setDue] = useState(isoDue);
  const [add, setAdd] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const candidates = s.people.filter((p) => p.lifecycle !== 'staff' && !s.assignments.some((a) => a.requestId === d.id && a.personId === p.id));
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api.updateRequest(d.id, due !== isoDue ? { defaultDueAt: at(due, '23:59', 'America/Lima') } : {}, add);
        setMsg(r.ok ? { tone: 'ok', text: 'Cambios guardados.' } : { tone: 'error', text: r.error });
        if (r.ok) {
          setAdd([]);
          announce('Solicitud actualizada.');
        }
      }}
    >
      <div className="field-grid">
        <Field id="edit-due" label="Vence">
          <input id="edit-due" className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
      {candidates.length > 0 && (
        <fieldset>
          <legend className="field-title">Agregar personas</legend>
          <div className="choice-grid">
            {candidates.map((p) => (
              <label key={p.id} className="checkbox-row">
                <input type="checkbox" checked={add.includes(p.id)} onChange={(e) => setAdd(e.target.checked ? [...add, p.id] : add.filter((x) => x !== p.id))} />
                {p.preferredName}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {msg && <Callout tone={msg.tone}>{msg.text}</Callout>}
      <div>
        <Button kind="primary" type="submit" disabled={due === isoDue && add.length === 0}>
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}
