import { guestStore } from '../storage/guest.ts';

/** Some quando o envio da tarefa 030 esvaziar a fila do aparelho. */
export function UnsentNotice() {
  return guestStore.unsent() ? (
    <p className="note" role="status">
      O que você fez neste aparelho ainda não foi enviado para a conta. Continua guardado aqui.
    </p>
  ) : null;
}
