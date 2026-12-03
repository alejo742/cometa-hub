// 'demo': in-memory synthetic repository (the original prototype).
// 'remote': signed in; requests, submissions, reviews, benefits, resources and profiles live in Supabase.
export type DataMode = 'demo' | 'remote';

let mode: DataMode = 'demo';
export const getMode = () => mode;
export const setMode = (m: DataMode) => {
  mode = m;
};
