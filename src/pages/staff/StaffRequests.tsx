import { useState } from 'react';
import { useApp, useAppState } from '../../app/AppContext';
import { at } from '../../data/fixtures';
import { STATE_LABEL } from '../../domain/requests';
import type { AssignmentState, RequestKind } from '../../domain/types';
import { Button, Callout, Field, PageHead, Pill } from '../../ui/components';
import { api } from '../../data/api';

const KIND_LABEL: Record<RequestKind, string> = {
  evidence: 'Evidencia / comprobante',
  response: 'Respuesta sí/no',
  conditional_document: 'Documento condicional',
  profile_update: 'Actualización de trayectoria',
};

export function StaffRequests() {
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

  const counts = (reqId: string) => {
    const c: Partial<Record<AssignmentState, number>> = {};
    for (const a of s.assignments.filter((x) => x.requestId === reqId)) c[a.state] = (c[a.state] ?? 0) + 1;
    return c;
  };

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Staff · solicitudes" title="Configurar solicitudes" lede="Cada solicitud define a quién se asigna, qué se pide, cómo se completa y qué recursos acompañan." />

      <div className="table-wrap">
        <table className="compact">
          <caption className="sr-only">Solicitudes existentes</caption>
          <thead>
            <tr>
              <th scope="col">Solicitud</th>
              <th scope="col">Tipo</th>
              <th scope="col">Respuesta / asistencia</th>
              <th scope="col">Se completa</th>
              <th scope="col">Recursos</th>
              <th scope="col">Estados</th>
            </tr>
          </thead>
          <tbody>
            {s.requestDefinitions.map((d) => (
              <tr key={d.id}>
                <td>
                  <strong>{d.title}</strong>
                  <div className="small muted">{d.owner}</div>
                </td>
                <td>{KIND_LABEL[d.kind]}</td>
                <td>
                  {d.responseRequired ? 'Respuesta obligatoria' : 'Respuesta opcional'}
                  {d.kind === 'response' && <div className="small">Asistencia {d.attendanceRequired ? 'obligatoria' : 'opcional'}</div>}
                  {d.allowNotApplicable && <div className="small">Admite «No aplica»</div>}
                </td>
                <td>{d.completionRule === 'staff_verified' ? 'Verificado por staff' : 'Autodeclarado'}</td>
                <td>
                  {d.resourceIds.map((rid) => (
                    <div key={rid} className="small">
                      {s.resources.find((r) => r.id === rid)?.versions.at(-1)?.title}{' '}
                      <button className="btn btn-ghost btn-small" onClick={async () => {
                          const r = await api.detachResource(d.id, rid);
                          announce(r.ok ? 'Recurso desvinculado.' : r.error);
                        }} aria-label="Desvincular recurso">
                        quitar
                      </button>
                    </div>
                  ))}
                </td>
                <td>
                  <div className="row" style={{ gap: 4 }}>
                    {Object.entries(counts(d.id)).map(([st, n]) => (
                      <Pill key={st} tone="neutral">
                        {STATE_LABEL[st as AssignmentState]}: {n}
                      </Pill>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        className="card stack"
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
        <h2 className="section-title">Nueva solicitud</h2>
        <div className="grid-2">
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
              <Field id="rb" label="Beneficio (opcional)" hint="Define la evidencia y los datos que se piden.">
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
          <Field id="rd" label="Vence (hora de Lima)">
            <input id="rd" className="input" type="date" value={form.due} onChange={(e) => set({ due: e.target.value })} />
          </Field>
        </div>
        <Field id="rdesc" label="Descripción para la persona">
          <textarea id="rdesc" className="textarea" value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        {form.kind === 'response' && (
          <label className="checkbox-row">
            <input type="checkbox" checked={form.attendanceRequired} onChange={(e) => set({ attendanceRequired: e.target.checked })} />
            La asistencia es obligatoria (la respuesta siempre lo es)
          </label>
        )}
        <label className="checkbox-row">
          <input type="checkbox" checked={form.allowNotApplicable} onChange={(e) => set({ allowNotApplicable: e.target.checked })} />
          Admite «No aplica» con motivo
        </label>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 700 }}>Asignar a (explícito; sin reglas automáticas de elegibilidad)</legend>
          <div className="grid-3" style={{ gap: 0 }}>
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
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 700 }}>Recursos vinculados</legend>
          <div className="grid-3" style={{ gap: 0 }}>
            {published.map((r) => (
              <label key={r.id} className="checkbox-row small">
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
        {created && <Callout tone="ok">Creada: «{created}». Aparece en «Mis gestiones» de cada persona asignada.</Callout>}
        <div>
          <Button kind="primary" type="submit">
            Crear y asignar
          </Button>
        </div>
      </form>
    </div>
  );
}
