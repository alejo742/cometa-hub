// Files the person selected in this tab. Kept only in memory; never written to browser storage.
// In connected mode a file is uploaded to the private `evidence` bucket only when a draft is saved
// or the request is submitted.

export const selectedFiles = new Map<string, File>();
/** evidence id → storage path, so a retried save or submit never uploads the same file twice. */
export const uploadedPaths = new Map<string, string>();
