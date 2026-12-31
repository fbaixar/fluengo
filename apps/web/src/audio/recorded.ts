// Áudio gravado: o nome do arquivo vem de quem fala e do texto, então não há índice para baixar.
// O gerador dos arquivos usa esta mesma conta.

/** Quem fala, sem acento nem maiúscula; narração e falas soltas ficam sem nome. */
function who(speaker: string) {
  const clean = speaker
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return clean === 'narration' ? '' : clean;
}

function hash(value: string, seed: number) {
  let result = seed;
  for (let i = 0; i < value.length; i++) {
    result = Math.imul(result ^ value.charCodeAt(i), 16777619) >>> 0;
  }
  return result.toString(16).padStart(8, '0');
}

export function recordedName(text: string, speaker = '') {
  const key = `${who(speaker)}\n${text}`;
  return `${hash(key, 0x811c9dc5)}${hash(key, 0x050c5d1f)}.mp3`;
}

/** Um só tocador: depois do primeiro toque, o navegador deixa as falas seguintes tocarem. */
let player: HTMLAudioElement | undefined;

const STALL_LIMIT_MS = 6000;

/** `missing` quando não há como tocar o arquivo. Devolve o cancelamento. */
export function playRecorded(
  url: string,
  rate: number,
  events: { started: () => void; ended: () => void; missing: () => void },
) {
  player ??= new Audio();
  const audio = player;
  let over = false;
  const finish = (event: () => void) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    event();
  };
  let heard = false;
  let timer: ReturnType<typeof setTimeout>;
  // Arquivo travado não avisa nada, nem no começo nem no meio: passou o prazo sem avançar,
  // desiste. Quem já ouviu um pedaço não ouve a frase de novo na voz do aparelho.
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () =>
        finish(() => {
          audio.pause();
          if (heard) events.ended();
          else events.missing();
        }),
      STALL_LIMIT_MS,
    );
  };
  watch();
  audio.onplaying = () => {
    if (over) return;
    heard = true;
    watch();
    events.started();
  };
  audio.ontimeupdate = () => {
    if (!over && heard) watch();
  };
  audio.onended = () => finish(events.ended);
  // Quebrou no meio: quem já ouviu um pedaço não ouve a frase de novo.
  audio.onerror = () => finish(heard ? events.ended : events.missing);
  audio.src = url;
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
  const playing = audio.play() as Promise<void> | undefined;
  if (!playing) finish(events.missing);
  else playing.catch(() => finish(events.missing));
  return () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    audio.pause();
  };
}
