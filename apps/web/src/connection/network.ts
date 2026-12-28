// O servidor respondeu (ou não): um aviso só para quem acompanha a conexão.
export const networkEvent = 'fluengo-network';

export function reportNetwork(ok: boolean): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent<boolean>(networkEvent, { detail: ok }));
}
