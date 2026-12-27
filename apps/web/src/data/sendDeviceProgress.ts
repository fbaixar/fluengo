// Ponto de ligação da tarefa 030: o envio do que foi feito neste aparelho é o módulo dela
// (os eventos saem de `guestStore.syncBatches()` e as respostas presas de `heldReviews`).
// Até lá nada é enviado daqui, e tudo continua guardado.
export async function sendDeviceProgress(): Promise<'sent' | 'failed'> {
  return 'failed';
}
