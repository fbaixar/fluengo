// Velocidade do áudio escolhida pela pessoa; vale para todo o site e fica só neste aparelho.
export const speeds = [0.5, 0.75, 1, 1.25, 1.5] as const;

const key = 'fluengo.audio.speed';
/** Sem armazenamento no navegador, a escolha vale enquanto a página estiver aberta. */
let unsaved: number | undefined;

export function readSpeed(): number {
  try {
    const stored = unsaved ?? Number(localStorage.getItem(key));
    return speeds.find((speed) => speed === stored) ?? 1;
  } catch {
    return 1;
  }
}

export function saveSpeed(speed: number) {
  try {
    localStorage.setItem(key, String(speed));
    unsaved = undefined;
  } catch {
    unsaved = speed;
  }
}
