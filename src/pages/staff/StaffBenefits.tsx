import { useState } from 'react';
import { useApp, useAppState } from '../../app/AppContext';
import { STAFF_REVIEWER } from '../../data/fixtures';
import { awardSummary, personName } from '../../data/selectors';
import { formatMoney, parseMajorToMinor, SUPPORTED_CURRENCIES, totalsByCurrency, type CurrencyCode } from '../../domain/money';
import type { BenefitDefinition, EvidenceRequirement, FieldDefinition, FundingMode } from '../../domain/types';
import { Button, Callout, Field, PageHead, Pill } from '../../ui/components';
import { api } from '../../data/api';
import { todayIso } from '../../data/clock';

const MODE_LABEL: Record<FundingMode, string> = {
  advance_with_evidence: 'Adelanto, luego evidencia',
  reimbursement: 'Reembolso (evidencia primero)',
  allowance_no_evidence: 'Asignación sin evidencia',
};
const PERIOD_LABEL: Record<BenefitDefinition['period'], string> = { academic_year: 'Año académico', travel_year: 'Año de viaje', event: 'Evento', month: 'Mensual' };
const STANDARD_FIELDS: FieldDefinition[] = [
  { key: 'merchant', label: 'Comercio', type: 'text', required: true },
  { key: 'purchaseDate', label: 'Fecha de compra', type: 'date', required: true },
  { key: 'total', label: 'Total', type: 'money', required: true },
];

function NewBenefitForm() {
  const { announce } = useApp();
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [purpose, setPurpose] = useState('');
  const [mode, setMode] = useState<FundingMode>('reimbursement');
  const [period, setPeriod] = useState<BenefitDefinition['period']>('event');
  const [evidence, setEvidence] = useState<EvidenceRequirement[]>([{ id: 'ev-1', label: 'Comprobante de pago', required: true }]);
  const [fields, setFields] = useState<string[]>(['total', 'purchaseDate']);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setError('');
        const r = await api.createBenefit({
          code,
          label,
          purpose,
          fundingMode: mode,
          period,
          evidence: mode === 'allowance_no_evidence' ? [] : evidence.filter((x) => x.label.trim()),
          fields: mode === 'allowance_no_evidence' ? [] : STANDARD_FIELDS.filter((f) => fields.includes(f.key)),
          createdBy: STAFF_REVIEWER,
        });
        if (!r.ok) return setError(r.error);
        setOk(`Categoría «${r.value.label}» creada como datos, sin cambiar código. Ya puedes asignarla y usarla en solicitudes.`);
        announce('Nueva categoría de beneficio creada.');
        setCode('');
        setLabel('');
        setPurpose('');
      }}
    >
      <h2 className="section-title">Nueva categoría de beneficio</h2>
      <p className="small muted">Ejemplo sintético para probar: «Congresos académicos», reembolso por evento.</p>
      <div className="field-grid">
        <Field id="bcode" label="Código">
          <input id="bcode" className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CONGRESO" />
        </Field>
        <Field id="blabel" label="Nombre">
          <input id="blabel" className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Congresos académicos" />
        </Field>
        <Field id="bmode" label="Modo de financiamiento">
          <select id="bmode" className="select" value={mode} onChange={(e) => setMode(e.target.value as FundingMode)}>
            {Object.entries(MODE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field id="bperiod" label="Periodo">
          <select id="bperiod" className="select" value={period} onChange={(e) => setPeriod(e.target.value as BenefitDefinition['period'])}>
            {Object.entries(PERIOD_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field id="bpurpose" label="Propósito">
        <input id="bpurpose" className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      </Field>
      {mode === 'allowance_no_evidence' ? (
        <Callout>Esta categoría no pide evidencia. Solo se registran asignaciones y pagos.</Callout>
      ) : (
        <>
          <fieldset className="stack">
            <legend style={{ fontWeight: 700 }}>Evidencia requerida</legend>
            {evidence.map((ev, i) => (
              <div key={ev.id} className="row">
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 200 }}
                  aria-label={`Evidencia ${i + 1}`}
                  value={ev.label}
                  onChange={(e) => setEvidence((xs) => xs.map((x) => (x.id === ev.id ? { ...x, label: e.target.value } : x)))}
                />
                <label className="checkbox-row">
                  <input type="checkbox" checked={ev.required} onChange={(e) => setEvidence((xs) => xs.map((x) => (x.id === ev.id ? { ...x, required: e.target.checked } : x)))} />
                  Obligatoria
                </label>
                <Button size="small" kind="ghost" onClick={() => setEvidence((xs) => xs.filter((x) => x.id !== ev.id))}>
                  Quitar
                </Button>
              </div>
            ))}
            <div>
              <Button size="small" onClick={() => setEvidence((xs) => [...xs, { id: `ev-${Date.now()}`, label: '', required: false }])}>
                Agregar evidencia
              </Button>
            </div>
          </fieldset>
          <fieldset className="row">
            <legend style={{ fontWeight: 700 }}>Datos que se piden</legend>
            {STANDARD_FIELDS.map((f) => (
              <label key={f.key} className="checkbox-row">
                <input type="checkbox" checked={fields.includes(f.key)} onChange={(e) => setFields((xs) => (e.target.checked ? [...xs, f.key] : xs.filter((x) => x !== f.key)))} />
                {f.label}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {error && <Callout tone="error">{error}</Callout>}
      {ok && <Callout tone="ok">{ok}</Callout>}
      <div>
        <Button kind="primary" type="submit">
          Crear categoría
        </Button>
      </div>
    </form>
  );
}

function AwardTools() {
  const s = useAppState();
  const { announce } = useApp();
  const members = s.people.filter((p) => p.lifecycle !== 'staff');
  const [personId, setPersonId] = useState(members[0].id);
  const [benefitId, setBenefitId] = useState(s.benefitDefinitions[0].id);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [amount, setAmount] = useState('');
  const [periodLabel, setPeriodLabel] = useState('2026-27');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [payAward, setPayAward] = useState('');
  const [payAmount, setPayAmount] = useState('');

  return (
    <div className="grid-2">
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const p = parseMajorToMinor(amount, currency);
          if (!p.ok) return setMsg({ tone: 'error', text: p.error });
          const r = await api.createAward(personId, benefitId, p.value, periodLabel, 'Asignación explícita creada en el prototipo.');
          setMsg(r.ok ? { tone: 'ok', text: 'Asignación creada. No determina elegibilidad de nadie más.' } : { tone: 'error', text: r.error });
          if (r.ok) announce('Asignación creada.');
        }}
      >
        <h2 className="section-title">Asignar a una persona</h2>
        <div className="field-grid">
          <Field id="ap" label="Persona">
            <select id="ap" className="select" value={personId} onChange={(e) => setPersonId(e.target.value)}>
              {members.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.preferredName}
                </option>
              ))}
            </select>
          </Field>
          <Field id="ab" label="Beneficio">
            <select id="ab" className="select" value={benefitId} onChange={(e) => setBenefitId(e.target.value)}>
              {s.benefitDefinitions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="aa" label="Monto (sintético)">
            <input id="aa" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field id="ac" label="Moneda">
            <select id="ac" className="select" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field id="aper" label="Periodo">
            <input id="aper" className="input" value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} />
          </Field>
        </div>
        {msg && <Callout tone={msg.tone}>{msg.text}</Callout>}
        <div>
          <Button kind="primary" type="submit">
            Crear asignación
          </Button>
        </div>
      </form>
      <form
        className="card stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const aw = s.awards.find((a) => a.id === payAward);
          if (!aw) return setMsg({ tone: 'error', text: 'Elige una asignación.' });
          const p = parseMajorToMinor(payAmount, aw.amount.currency);
          if (!p.ok) return setMsg({ tone: 'error', text: p.error });
          const r = await api.recordDisbursement(aw.id, p.value, todayIso(), 'Registro manual en el prototipo.');
          setMsg(r.ok ? { tone: 'ok', text: 'Pago registrado (sintético). Es independiente de aprobar evidencia.' } : { tone: 'error', text: r.error });
        }}
      >
        <h2 className="section-title">Registrar un pago</h2>
        <p className="small muted">Registro manual de un pago ya hecho por fuera. No mueve dinero.</p>
        <Field id="pa" label="Asignación">
          <select id="pa" className="select" value={payAward} onChange={(e) => setPayAward(e.target.value)}>
            <option value="">Elige…</option>
            {s.awards.map((a) => (
              <option key={a.id} value={a.id}>
                {personName(s, a.personId)} · {s.benefitDefinitions.find((b) => b.id === a.benefitId)?.label} · {a.amount.currency}
              </option>
            ))}
          </select>
        </Field>
        <Field id="pm" label="Monto en la moneda de la asignación">
          <input id="pm" className="input" inputMode="decimal" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
        </Field>
        <div>
          <Button type="submit">Registrar pago</Button>
        </div>
      </form>
    </div>
  );
}

export function StaffBenefits() {
  const s = useAppState();
  const summaries = s.awards.map((a) => awardSummary(s, a));
  const awardTotals = totalsByCurrency(s.awards.map((a) => a.amount));

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Staff · beneficios" title="Beneficios y evidencia" lede="Categorías configurables, asignaciones explícitas por persona y pagos registrados por separado. Montos sintéticos." />

      <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla (desplázate si no cabe)">
        <table className="compact">
          <caption className="sr-only">Categorías de beneficio</caption>
          <thead>
            <tr>
              <th scope="col">Categoría</th>
              <th scope="col">Modo</th>
              <th scope="col">Periodo</th>
              <th scope="col">Evidencia</th>
              <th scope="col">Datos</th>
            </tr>
          </thead>
          <tbody>
            {s.benefitDefinitions.map((b) => (
              <tr key={b.id}>
                <td>
                  <strong>{b.label}</strong> <span className="small muted mono">{b.code}</span>
                  <div className="small muted">{b.purpose}</div>
                </td>
                <td>{MODE_LABEL[b.fundingMode]}</td>
                <td>{PERIOD_LABEL[b.period]}</td>
                <td>{b.evidence.length === 0 ? <Pill tone="neutral">No requiere</Pill> : b.evidence.map((e) => <div key={e.id}>{e.label}{e.required ? '' : ' (opcional)'}</div>)}</td>
                <td className="small">{b.fields.map((f) => f.label).join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="stack" aria-labelledby="awards">
        <h2 id="awards" className="section-title">
          Asignaciones por persona
        </h2>
        <p className="small muted">
          Total asignado por moneda (nunca sumamos monedas distintas): {awardTotals.map((m) => formatMoney(m)).join(' · ')}. «Por documentar» compara adelantos registrados con evidencia aprobada; no es un saldo bancario.
        </p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla (desplázate si no cabe)">
          <table className="compact">
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Beneficio</th>
                <th scope="col" className="num">Asignado</th>
                <th scope="col" className="num">Pagos registrados</th>
                <th scope="col" className="num">Programado</th>
                <th scope="col" className="num">Evidencia aprobada</th>
                <th scope="col" className="num">En revisión</th>
                <th scope="col" className="num">Por documentar / por pagar</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map((x) => {
                const b = s.benefitDefinitions.find((d) => d.id === x.award.benefitId);
                return (
                  <tr key={x.award.id}>
                    <td>{personName(s, x.award.personId)}</td>
                    <td>
                      {b?.label}
                      <div className="small muted">{x.award.periodLabel}</div>
                    </td>
                    <td className="num">{formatMoney(x.award.amount)}</td>
                    <td className="num">{formatMoney(x.recorded)}</td>
                    <td className="num">{x.scheduled.amountMinor ? formatMoney(x.scheduled) : '—'}</td>
                    <td className="num">{x.evidenceRequired ? formatMoney(x.acceptedEvidence) : 'No requiere'}</td>
                    <td className="num">{x.evidenceRequired ? formatMoney(x.pendingEvidence) : '—'}</td>
                    <td className="num">
                      {x.remainingToDocument ? `Por documentar: ${formatMoney(x.remainingToDocument)}` : x.approvedNotYetPaid ? `Aprobado sin pago registrado: ${formatMoney(x.approvedNotYetPaid)}` : '—'}
                      {x.otherCurrencyEvidence.length > 0 && <div className="small changed-note">Evidencia en otra moneda: {x.otherCurrencyEvidence.map((m) => formatMoney(m)).join(', ')} (sin convertir)</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="small muted">Diego y Sofía son parte de la comunidad con ayuda universitaria y no tienen asignaciones de Cometa: la membresía no implica un beneficio.</p>
        {s.coverageNotes.map((c) => (
          <p key={c.id} className="small">
            Cobertura registrada · {personName(s, c.personId)} · {s.benefitDefinitions.find((b) => b.id === c.benefitId)?.label}: {c.reason}
          </p>
        ))}
      </section>

      <AwardTools />
      <NewBenefitForm />
    </div>
  );
}
