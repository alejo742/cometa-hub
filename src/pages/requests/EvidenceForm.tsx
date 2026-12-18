import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { repo, simulateLatency, useApp, useAppState } from '../../app/AppContext';
import { ME } from '../../data/fixtures';
import { newId } from '../../data/repository';
import { selectedFiles } from '../../data/files';
import { signedEvidenceUrl } from '../../data/api';
import { getMode } from '../../data/mode';
import { duplicateChecksums, latestRevision } from '../../data/selectors';
import { ACCEPTED_TYPES, checkLocalFile, EXAMPLE_VALUES_NOT_FROM_FILE, extractSample, SAMPLE_FILES } from '../../domain/extraction';
import { isCurrencyCode, parseMajorToMinor, SUPPORTED_CURRENCIES } from '../../domain/money';
import type { BenefitDefinition, EvidenceRef, FieldValue, RequestAssignment, RequestDefinition, SubmissionRevision } from '../../domain/types';
import { Button, Callout, Field, SimBadge } from '../../ui/components';
import { api } from '../../data/api';
import { now as clockNow } from '../../data/clock';

/** Object URLs for local previews live only in memory for this tab; never persisted or uploaded. */
const previewUrls = new Map<string, string>();

const FIELD_KEYS = ['merchant', 'purchaseDate', 'total', 'currency'] as const;
const FIELD_LABELS: Record<(typeof FIELD_KEYS)[number], string> = { merchant: 'Comercio', purchaseDate: 'Fecha de compra', total: 'Total', currency: 'Moneda' };

async function sha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const FAILURE_TEXT: Record<string, string> = {
  unsupported: 'Formato no admitido',
  unreadable: 'No se pudo leer',
  too_large: 'Archivo demasiado grande',
};

function SampleReceipt({ fileId }: { fileId: string }) {
  if (fileId === 'sample-danado') {
    return (
      <div className="stack" style={{ placeItems: 'center', padding: 'var(--s-5)' }}>
        <p className="display" style={{ fontSize: '2rem' }}>
          ✕
        </p>
        <p>Vista previa no disponible: el archivo de ejemplo está dañado.</p>
      </div>
    );
  }
  const blurry = fileId === 'sample-sin-total';
  return (
    <svg viewBox="0 0 220 300" role="img" aria-label={blurry ? 'Vista previa sintética: recibo borroso de dos páginas' : 'Vista previa sintética: recibo de librería'} style={{ maxHeight: 360, filter: blurry ? 'blur(1.4px)' : undefined }}>
      <rect x="10" y="6" width="200" height="288" fill="#fff" stroke="#000" strokeWidth="3" />
      <text x="110" y="38" textAnchor="middle" fontFamily="monospace" fontSize="13" fontWeight="bold">
        {blurry ? 'TIENDA DE APUNTES' : 'LIBRERÍA CAMPUS NORTE'}
      </text>
      <text x="110" y="56" textAnchor="middle" fontFamily="monospace" fontSize="9">
        EJEMPLO SINTÉTICO · NO VÁLIDO
      </text>
      <text x="24" y="86" fontFamily="monospace" fontSize="10">
        {blurry ? 'FECHA: ??/??/2026' : 'FECHA: 18/11/2026'}
      </text>
      {['Libro de cálculo', 'Cuaderno x3', 'Lápices'].map((t, i) => (
        <g key={t}>
          <text x="24" y={118 + i * 22} fontFamily="monospace" fontSize="10">
            {t}
          </text>
          <text x="196" y={118 + i * 22} textAnchor="end" fontFamily="monospace" fontSize="10">
            {['$71.00', '$12.90', '$3.50'][i]}
          </text>
        </g>
      ))}
      <line x1="24" x2="196" y1="200" y2="200" stroke="#000" strokeDasharray="4 3" />
      <text x="24" y="226" fontFamily="monospace" fontSize="13" fontWeight="bold">
        TOTAL
      </text>
      <text x="196" y="226" textAnchor="end" fontFamily="monospace" fontSize="13" fontWeight="bold">
        {blurry ? '$ ▒▒.▒▒' : '$87.40'}
      </text>
      {blurry && (
        <text x="110" y="270" textAnchor="middle" fontFamily="monospace" fontSize="9">
          página 1 de 2
        </text>
      )}
    </svg>
  );
}

export function Preview({ ev }: { ev: EvidenceRef }) {
  if (ev.origin === 'synthetic-sample') {
    const sample = SAMPLE_FILES.find((f) => f.checksum === ev.checksum);
    return <div className="preview">{sample ? <SampleReceipt fileId={sample.id} /> : <p>Archivo de ejemplo</p>}</div>;
  }
  return <FilePreview ev={ev} />;
}

/** Local object URL in this tab, or (connected mode) a 5-minute signed URL for the uploaded original. */
function FilePreview({ ev }: { ev: EvidenceRef }) {
  const local = previewUrls.get(ev.id);
  const [signed, setSigned] = useState<string | null>(null);
  useEffect(() => {
    if (local || !ev.storagePath || getMode() !== 'remote') return;
    let live = true;
    void signedEvidenceUrl(ev.storagePath).then((u) => live && setSigned(u));
    return () => {
      live = false;
    };
  }, [local, ev.storagePath]);
  const url = local ?? signed;
  if (!url || ['unsupported', 'unreadable', 'too_large'].includes(ev.extraction))
    return (
      <div className="preview">
        <p className="muted" style={{ padding: 'var(--s-4)' }}>
          {url
            ? 'Sin vista previa para este archivo.'
            : ev.storagePath
              ? 'Cargando vista previa del original guardado…'
              : 'Vista previa disponible solo en esta pestaña (el archivo no se guarda).'}
        </p>
      </div>
    );
  return (
    <div className="preview">
      {ev.mimeType === 'application/pdf' ? (
        <object data={url} type="application/pdf" aria-label={`Vista previa de ${ev.fileName}`}>
          <p style={{ padding: 'var(--s-4)' }}>Tu navegador no muestra PDFs aquí. El archivo sigue seleccionado.</p>
        </object>
      ) : (
        <img src={url} alt={`Vista previa de ${ev.fileName}`} />
      )}
    </div>
  );
}

interface Props {
  assignment: RequestAssignment;
  def: RequestDefinition;
  benefit?: BenefitDefinition;
  onSubmitted: (rev: SubmissionRevision, replayed: boolean) => void;
}

export function EvidenceForm({ assignment, def, benefit, onSubmitted }: Props) {
  const { announce, prefs, variant } = useApp();
  const s = useAppState();
  const sub = s.submissions.find((x) => x.assignmentId === assignment.id);
  const prior = latestRevision(sub);
  const requirements = benefit?.evidence.length ? benefit.evidence : [{ id: 'ev-doc', label: 'Documento', required: true }];

  // Start from the draft, else (for corrections) from the last revision so nothing has to be retyped.
  const [values, setValues] = useState<Record<string, FieldValue>>(() => structuredClone(sub?.draft?.values ?? prior?.values ?? {}));
  const [evidence, setEvidence] = useState<EvidenceRef[]>(() => structuredClone(sub?.draft?.evidence ?? prior?.evidence ?? []));
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'submit' | 'check' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uncertain, setUncertain] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(sub?.draft?.savedAt ?? null);
  const keyRef = useRef(newId('idem'));
  const errorRef = useRef<HTMLDivElement>(null);
  const correctionNotes = assignment.state === 'changes_requested' ? prior?.reviews.at(-1) : undefined;
  const dropVariant = variant('fileDrop');

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const hasProposals = Object.values(values).some((v) => v.provenance);
  const fromSimulation = evidence.some((e) => e.extraction === 'needs_confirmation');

  function setField(key: string, value: string) {
    setValues((prev) => ({ ...prev, [key]: { ...prev[key], value } }));
    setFieldErrors((e) => ({ ...e, [key]: '' }));
    setReviewed(false);
  }

  async function addLocalFile(reqId: string, file: File) {
    setFileErrors((e) => ({ ...e, [reqId]: '' }));
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const check = checkLocalFile({ name: file.name, type: file.type, size: file.size, head });
    const id = newId('ev');
    const checksum = check.status === 'accepted' ? await sha256(file) : 'no-calculado';
    const ev: EvidenceRef = {
      id,
      requirementId: reqId,
      origin: 'local-selection',
      fileName: file.name,
      mimeType: check.status === 'accepted' ? check.mimeType : file.type || 'desconocido',
      sizeBytes: file.size,
      checksum,
      pages: 1,
      extraction: check.status === 'accepted' ? 'manual_entry' : check.status,
    };
    if (check.status === 'accepted') {
      previewUrls.set(id, URL.createObjectURL(file));
      selectedFiles.set(id, file); // memory only; uploaded on save/submit in connected mode
      const dup = duplicateChecksums(repo.getState(), checksum);
      if (dup.length) ev.duplicateOf = dup[0].reference;
      announce('Archivo seleccionado. Este prototipo no lee su contenido: completa los datos a mano.');
    } else {
      setFileErrors((e) => ({ ...e, [reqId]: check.message }));
      announce(`${FAILURE_TEXT[check.status]}. ${check.message}`);
    }
    setEvidence((prev) => [...prev.filter((e) => e.requirementId !== reqId), ev]);
    setReviewed(false);
  }

  function applySample(reqId: string, sampleId: string) {
    const sample = SAMPLE_FILES.find((f) => f.id === sampleId)!;
    const result = extractSample(sample);
    const ev: EvidenceRef = {
      id: newId('ev'),
      requirementId: reqId,
      origin: 'synthetic-sample',
      fileName: sample.fileName,
      mimeType: sample.mimeType,
      sizeBytes: sample.sizeBytes,
      checksum: sample.checksum,
      pages: sample.pages,
      extraction: result.status,
    };
    const dup = duplicateChecksums(repo.getState(), sample.checksum);
    if (dup.length) ev.duplicateOf = dup[0].reference;
    setEvidence((prev) => [...prev.filter((e) => e.requirementId !== reqId), ev]);
    setFileErrors((e) => ({ ...e, [reqId]: result.status === 'unreadable' ? 'No pudimos leer este archivo (simulación de archivo dañado). Sube otro o ingresa los datos a mano.' : '' }));
    if (result.status === 'needs_confirmation') {
      setValues((prev) => ({ ...prev, ...result.values }));
      announce('Simulación: propusimos datos del archivo de ejemplo. Revísalos antes de enviar.');
    } else announce('No pudimos leer el archivo de ejemplo dañado. Puedes ingresar los datos a mano.');
    setReviewed(false);
  }

  function removeEvidence(id: string) {
    const url = previewUrls.get(id);
    if (url) URL.revokeObjectURL(url);
    previewUrls.delete(id);
    setEvidence((prev) => prev.filter((e) => e.id !== id));
  }

  function validateFields(): boolean {
    const errs: Record<string, string> = {};
    for (const f of benefit?.fields ?? []) if (f.required && !values[f.key]?.value?.trim()) errs[f.key] = 'Este dato es obligatorio. Si no aparece en el comprobante, escríbelo tú.';
    if (benefit?.fields.some((f) => f.type === 'money') && !values.currency?.value) errs.currency = 'Elige la moneda: no la suponemos.';
    const cur = values.currency?.value ?? '';
    if (values.total?.value && isCurrencyCode(cur)) {
      const p = parseMajorToMinor(values.total.value, cur);
      if (!p.ok) errs.total = p.error;
    }
    setFieldErrors(errs);
    return Object.values(errs).every((e) => !e);
  }

  async function saveDraft() {
    setBusy('draft');
    setError(null);
    await simulateLatency(300);
    const r = await api.saveDraft(assignment.id, values, evidence, ME);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setSavedAt(clockNow());
    announce('Borrador guardado.');
  }

  async function submit() {
    if (busy) return; // double-activation guard; the repository is also idempotent
    setError(null);
    if (!validateFields()) {
      setError('Revisa los datos marcados antes de enviar.');
      return;
    }
    if (!reviewed) {
      setError('Confirma que revisaste los datos antes de enviar.');
      return;
    }
    setBusy('submit');
    await simulateLatency(600);
    const confirmed = evidence.map((e) => (e.extraction === 'needs_confirmation' ? { ...e, extraction: 'confirmed' as const } : e));
    const r = await api.submit({ assignmentId: assignment.id, idempotencyKey: keyRef.current, actor: ME, values, evidence: confirmed });
    if (r.ok && prefs.simulateNetworkFailure && !uncertain) {
      // Simulated lost response: the repository recorded it, but the client did not hear back.
      setBusy(null);
      setUncertain(true);
      announce('No pudimos confirmar si tu envío llegó. Puedes revisar el estado o reintentar sin duplicarlo.');
      return;
    }
    setBusy(null);
    if (!r.ok) return setError(r.error);
    onSubmitted(r.value.revision, r.value.replayed);
  }

  async function checkStatus() {
    setBusy('check');
    await simulateLatency(300);
    setBusy(null);
    const rev = repo.submissionFor(assignment.id)?.revisions.find((x) => x.idempotencyKey === keyRef.current);
    if (rev) onSubmitted(rev, true);
    else {
      setUncertain(false);
      setError('No encontramos tu envío. Puedes enviarlo de nuevo.');
    }
  }

  const usedSampleIds = useMemo(() => new Set(evidence.map((e) => e.checksum)), [evidence]);

  return (
    <div className="stack-lg">
      {correctionNotes && (
        <Callout tone="warn" title="Te pidieron un cambio">
          <p>{correctionNotes.message}</p>
          {Object.entries(correctionNotes.fieldNotes).map(([k, n]) => (
            <p key={k} className="small">
              {FIELD_LABELS[k as keyof typeof FIELD_LABELS] ?? k}: {n}
            </p>
          ))}
          <p className="small" style={{ marginTop: 'var(--s-2)' }}>
            Tu envío anterior se conserva en el historial. Corrige lo necesario y vuelve a enviar.
          </p>
        </Callout>
      )}

      {requirements.map((req) => {
        const ev = evidence.find((e) => e.requirementId === req.id);
        const errId = `file-${req.id}-error`;
        const onDrop = (e: DragEvent) => {
          e.preventDefault();
          setDragOver(null);
          const f = e.dataTransfer.files[0];
          if (f) void addLocalFile(req.id, f);
        };
        return (
          <section key={req.id} className="stack" aria-labelledby={`req-${req.id}`}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 id={`req-${req.id}`}>
                {req.label} {req.required ? <span className="small muted">(obligatorio)</span> : <span className="small muted">(opcional)</span>}
              </h3>
            </div>
            <div className="grid-2">
              <div className="stack">
                <label
                  className="dropzone"
                  data-active={dragOver === req.id}
                  data-variant={dropVariant}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(req.id);
                  }}
                  onDragLeave={() => setDragOver(null)}
                  onDrop={onDrop}
                >
                  <span style={{ fontWeight: 700 }}>Arrastra un archivo o elige uno</span>
                  <span className="small muted">PDF, JPEG o PNG · hasta 10 MB · {getMode() === 'remote' ? 'se sube a un espacio privado solo al guardar o enviar' : 'se queda en tu navegador, no se sube'}</span>
                  <input
                    type="file"
                    accept={Object.entries(ACCEPTED_TYPES)
                      .flatMap(([m, t]) => [m, ...t.ext.map((x) => `.${x}`)])
                      .join(',')}
                    aria-describedby={fileErrors[req.id] ? errId : undefined}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void addLocalFile(req.id, f);
                      e.target.value = '';
                    }}
                    onFocus={() => setDragOver(req.id)}
                    onBlur={() => setDragOver(null)}
                    style={{ maxWidth: '100%' }}
                  />
                </label>
                <div className="field">
                  <label htmlFor={`sample-${req.id}`}>O usa un archivo de ejemplo sintético</label>
                  <div className="row">
                    <select id={`sample-${req.id}`} className="select" style={{ flex: 1, minWidth: 200 }} defaultValue="">
                      <option value="" disabled>
                        Elige un ejemplo…
                      </option>
                      {SAMPLE_FILES.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.description}
                          {usedSampleIds.has(f.checksum) ? ' (en uso)' : ''}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="small"
                      onClick={() => {
                        const sel = document.getElementById(`sample-${req.id}`) as HTMLSelectElement;
                        if (sel.value) applySample(req.id, sel.value);
                        else setFileErrors((e) => ({ ...e, [req.id]: 'Primero elige un ejemplo de la lista.' }));
                      }}
                    >
                      Usar ejemplo
                    </Button>
                  </div>
                </div>
                {fileErrors[req.id] && (
                  <div id={errId}>
                    <Callout tone="error" title={ev ? FAILURE_TEXT[ev.extraction] ?? 'Problema con el archivo' : 'Problema con el archivo'}>
                      <p>{fileErrors[req.id]}</p>
                      <p className="small">Puedes seguir: ingresa los datos a mano y sube un archivo válido cuando lo tengas.</p>
                    </Callout>
                  </div>
                )}
              </div>
              <div className="stack">
                {ev ? (
                  <>
                    <Preview ev={ev} />
                    <div className="file-meta small">
                      <span>
                        📎 {ev.fileName} · {(ev.sizeBytes / 1024).toFixed(0)} KB{ev.pages > 1 ? ` · ${ev.pages} páginas` : ''}
                      </span>
                      <Button size="small" kind="ghost" onClick={() => removeEvidence(ev.id)}>
                        Quitar
                      </Button>
                    </div>
                    {ev.origin === 'local-selection' && ev.extraction === 'manual_entry' && (
                      <Callout tone="sim" title="Simulación: no leímos tu archivo">
                        <p className="small">Este prototipo no extrae datos de archivos reales. Completa los campos a mano.</p>
                        <Button
                          size="small"
                          onClick={() => {
                            setValues((p) => ({ ...p, ...structuredClone(EXAMPLE_VALUES_NOT_FROM_FILE) }));
                            setReviewed(false);
                          }}
                        >
                          Rellenar con datos de ejemplo (no vienen de tu archivo)
                        </Button>
                      </Callout>
                    )}
                    {ev.duplicateOf && (
                      <Callout tone="warn" title="Posible duplicado">
                        <p className="small">Este archivo parece igual a uno enviado antes ({ev.duplicateOf}). Puedes enviarlo; una persona lo revisará. No es una acusación.</p>
                      </Callout>
                    )}
                  </>
                ) : (
                  <div className="preview">
                    <p className="muted" style={{ padding: 'var(--s-4)' }}>
                      Aquí verás tu archivo.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })}

      <section className="card stack" aria-labelledby="fields-title">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 id="fields-title">Revisa estos datos antes de enviar</h3>
          {fromSimulation && <SimBadge>Datos propuestos por simulación</SimBadge>}
        </div>
        {hasProposals && <p className="small muted">Cada dato indica de dónde salió. Si lo cambias, guardamos también lo que se propuso.</p>}
        <div className="field-grid">
          {FIELD_KEYS.map((k) => {
            const v = values[k];
            const id = `f-${k}`;
            const describedBy = [v?.provenance ? `${id}-prov` : '', fieldErrors[k] ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
            return (
              <Field key={k} id={id} label={FIELD_LABELS[k]} error={fieldErrors[k]}>
                {k === 'currency' ? (
                  <select id={id} className="select" value={v?.value ?? ''} onChange={(e) => setField(k, e.target.value)} aria-invalid={!!fieldErrors[k]} aria-describedby={describedBy}>
                    <option value="">Elige…</option>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={id}
                    className="input"
                    type={k === 'purchaseDate' ? 'date' : 'text'}
                    inputMode={k === 'total' ? 'decimal' : undefined}
                    value={v?.value ?? ''}
                    onChange={(e) => setField(k, e.target.value)}
                    aria-invalid={!!fieldErrors[k]}
                    aria-describedby={describedBy}
                    placeholder={k === 'total' ? '0.00' : undefined}
                  />
                )}
                {v?.provenance && (
                  <span className="provenance" id={`${id}-prov`}>
                    {v.provenance}
                    {v.confidence ? ` · confianza ${v.confidence}` : ''}
                  </span>
                )}
                {v?.proposed !== undefined && v.proposed !== v.value && <span className="changed-note">Cambiaste el valor propuesto («{v.proposed || 'vacío'}»).</span>}
              </Field>
            );
          })}
        </div>
        <label className="checkbox-row">
          <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
          Revisé el archivo y los datos; están correctos.
        </label>
      </section>

      {error && (
        <div ref={errorRef} tabIndex={-1}>
          <Callout tone="error" title="Antes de enviar">
            <p>{error}</p>
          </Callout>
        </div>
      )}

      {uncertain ? (
        <Callout tone="warn" title="No sabemos si tu envío llegó">
          <p>Simulamos un corte de conexión. Revisa el estado o reintenta: usamos la misma clave, así que no se duplicará.</p>
          <div className="row" style={{ marginTop: 'var(--s-2)' }}>
            <Button kind="primary" onClick={checkStatus} loading={busy === 'check'}>
              Revisar estado
            </Button>
            <Button
              onClick={() => {
                setUncertain(false);
                void (async () => {
                  setBusy('submit');
                  await simulateLatency(400);
                  const r = await api.submit({ assignmentId: assignment.id, idempotencyKey: keyRef.current, actor: ME, values, evidence });
                  setBusy(null);
                  if (r.ok) onSubmitted(r.value.revision, r.value.replayed);
                  else setError(r.error);
                })();
              }}
              loading={busy === 'submit'}
            >
              Reintentar
            </Button>
          </div>
        </Callout>
      ) : (
        <div className="row">
          <Button kind="primary" onClick={submit} loading={busy === 'submit'} disabled={busy !== null && busy !== 'submit'}>
            {assignment.state === 'changes_requested' ? 'Reenviar con el cambio' : 'Enviar'}
          </Button>
          <Button onClick={saveDraft} loading={busy === 'draft'} disabled={busy !== null && busy !== 'draft'}>
            Guardar borrador
          </Button>
          {savedAt && <span className="small muted">Borrador guardado</span>}
        </div>
      )}
      {def.completionRule === 'staff_verified' && <p className="small muted">Después de enviar, una persona del equipo lo revisará. Aprobar tu comprobante no significa que se registró un pago.</p>}
    </div>
  );
}
