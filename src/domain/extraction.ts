// Deterministic MOCK extraction. Nothing here reads document contents.
// Synthetic sample files have predefined proposals. Arbitrary local files get validation only:
// the UI must say that the file was NOT read and offer manual entry.

import type { ExtractionStatus, FieldValue } from './types';

export const ACCEPTED_TYPES: Record<string, { label: string; ext: string[]; magic: number[][] }> = {
  'application/pdf': { label: 'PDF', ext: ['pdf'], magic: [[0x25, 0x50, 0x44, 0x46]] },
  'image/jpeg': { label: 'JPEG', ext: ['jpg', 'jpeg'], magic: [[0xff, 0xd8, 0xff]] },
  'image/png': { label: 'PNG', ext: ['png'], magic: [[0x89, 0x50, 0x4e, 0x47]] },
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export interface FileCheckInput {
  name: string;
  type: string;
  size: number;
  /** First bytes of the file, read locally in the browser. */
  head: Uint8Array;
}

export type FileCheck =
  | { status: 'accepted'; mimeType: string }
  | { status: Exclude<ExtractionStatus, 'needs_confirmation' | 'manual_entry' | 'confirmed'>; message: string };

export function checkLocalFile(f: FileCheckInput): FileCheck {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  const entry = Object.entries(ACCEPTED_TYPES).find(([mime, t]) => mime === f.type || t.ext.includes(ext));
  if (!entry) {
    const hint = ['heic', 'heif'].includes(ext)
      ? 'Las fotos HEIC aún no se aceptan. Expórtala como JPEG o PNG.'
      : ['doc', 'docx'].includes(ext)
        ? 'Los documentos Word aún no se aceptan. Guárdalo como PDF.'
        : 'Por ahora aceptamos PDF, JPEG y PNG.';
    return { status: 'unsupported', message: hint };
  }
  if (f.size === 0) return { status: 'unreadable', message: 'El archivo está vacío. Prueba con otro o ingresa los datos a mano.' };
  if (f.size > MAX_FILE_BYTES)
    return { status: 'too_large', message: 'El archivo pesa más de 10 MB. Reduce su tamaño o ingresa los datos a mano.' };
  const [mime, type] = entry;
  const matches = type.magic.some((sig) => sig.every((b, i) => f.head[i] === b));
  if (!matches)
    return {
      status: 'unreadable',
      message: `El archivo dice ser ${type.label}, pero su contenido no lo parece (puede estar dañado o protegido). Puedes ingresar los datos a mano.`,
    };
  return { status: 'accepted', mimeType: mime };
}

export interface SampleFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pages: number;
  checksum: string;
  description: string;
  outcome: 'readable' | 'missing-total' | 'unreadable';
  proposals: Record<string, FieldValue>;
}

const SIM = 'Simulación · valor predefinido para este archivo de ejemplo';

export const SAMPLE_FILES: SampleFile[] = [
  {
    id: 'sample-libreria',
    fileName: 'ejemplo-recibo-libreria.png',
    mimeType: 'image/png',
    sizeBytes: 184_320,
    pages: 1,
    checksum: 'sim-sha256-libreria-0001',
    description: 'Recibo sintético de una librería universitaria.',
    outcome: 'readable',
    proposals: {
      merchant: { value: 'Librería Campus Norte', proposed: 'Librería Campus Norte', provenance: `${SIM} (encabezado)`, confidence: 'alta' },
      purchaseDate: { value: '2026-11-18', proposed: '2026-11-18', provenance: `${SIM} (fecha impresa)`, confidence: 'media' },
      total: { value: '87.40', proposed: '87.40', provenance: `${SIM} (línea TOTAL)`, confidence: 'alta' },
      currency: { value: 'USD', proposed: 'USD', provenance: `${SIM} (símbolo $; supuesto)`, confidence: 'baja' },
    },
  },
  {
    id: 'sample-sin-total',
    fileName: 'ejemplo-recibo-borroso.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 402_112,
    pages: 2,
    checksum: 'sim-sha256-borroso-0002',
    description: 'PDF sintético de dos páginas sin total legible.',
    outcome: 'missing-total',
    proposals: {
      merchant: { value: 'Tienda de Apuntes S.A.C.', proposed: 'Tienda de Apuntes S.A.C.', provenance: `${SIM} (página 1)`, confidence: 'media' },
      purchaseDate: { value: '', provenance: 'Simulación · no encontrado; no lo inventamos', confidence: 'baja' },
      total: { value: '', provenance: 'Simulación · no encontrado; no lo inventamos', confidence: 'baja' },
      currency: { value: '', provenance: 'Simulación · no encontrado; no lo inventamos', confidence: 'baja' },
    },
  },
  {
    id: 'sample-danado',
    fileName: 'ejemplo-danado.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 12_004,
    pages: 0,
    checksum: 'sim-sha256-danado-0003',
    description: 'PDF sintético dañado: no se puede leer.',
    outcome: 'unreadable',
    proposals: {},
  },
];

export function extractSample(sample: SampleFile): { status: ExtractionStatus; values: Record<string, FieldValue> } {
  if (sample.outcome === 'unreadable') return { status: 'unreadable', values: {} };
  return { status: 'needs_confirmation', values: structuredClone(sample.proposals) };
}

/** Example values offered only on explicit request for local files; labelled as NOT coming from the file. */
export const EXAMPLE_VALUES_NOT_FROM_FILE: Record<string, FieldValue> = {
  merchant: { value: 'Comercio de ejemplo', provenance: 'Ejemplo · no proviene de tu archivo' },
  purchaseDate: { value: '2026-11-20', provenance: 'Ejemplo · no proviene de tu archivo' },
  total: { value: '25.00', provenance: 'Ejemplo · no proviene de tu archivo' },
  currency: { value: 'USD', provenance: 'Ejemplo · no proviene de tu archivo' },
};
