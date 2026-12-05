export type ActivationMode = 'default' | 'quick' | 'full' | 'tour';

/** Parse canonical activation modes while accepting the existing query aliases. */
export function activationMode(search: URLSearchParams): ActivationMode {
  const mode = search.get('mode');
  if (mode === 'quick' || mode === 'full' || mode === 'tour') return mode;
  if (search.get('full') === '1') return 'full';
  if (search.get('view') === 'onboarding') return 'tour';
  return 'default';
}

export function activationModeSearch(mode: Exclude<ActivationMode, 'default'>): URLSearchParams {
  return new URLSearchParams({ mode });
}
