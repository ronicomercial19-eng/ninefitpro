export function cyclePublishError(error: unknown) {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error ?? '');
  if (message.includes('cycle_dates_already_prescribed')) return {
    conflict: true,
    message: 'Uma ou mais datas já têm treino prescrito. Nenhuma sessão deste ciclo foi publicada. Escolha outro período e revise os dias antes de autorizar novamente.',
  };
  return { conflict: false, message: 'Não foi possível publicar o ciclo. ' + message };
}
