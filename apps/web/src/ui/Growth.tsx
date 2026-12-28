import { uiLocale } from '../language/locale.ts';
import { copy } from '../language/messages/ui.ts';
// O momento em que o ovo nasce ou o filhote cresce de fase. Curto e dá para pular.
import { fluiStageSchema, type FluiResponse, type FluiStage } from '@fluengo/contracts';
import { parseFluiName } from '@fluengo/learning';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSession } from '../data/session.tsx';
import { useSynced } from '../data/useSync.ts';
import { Companion } from '../flui/Companion.tsx';
import { stageLabels } from '../flui/labels.ts';

const rank = (stage: FluiStage) => fluiStageSchema.options.indexOf(stage);
const seenKey = (owner: string) => `fluengo.stage.${owner}`;

function readSeen(owner: string) {
  try {
    return fluiStageSchema.safeParse(localStorage.getItem(seenKey(owner))).data;
  } catch {
    return undefined;
  }
}
function saveSeen(owner: string, stage: FluiStage) {
  try {
    localStorage.setItem(seenKey(owner), stage);
  } catch {
    // Sem armazenamento, o momento pode se repetir.
  }
}

export function Growth({ onNamed }: { onNamed?: () => void }) {
  const { source } = useSession();
  /** O ovo pode abrir quando o envio chega à conta. */
  const [sent, setSent] = useState(0);
  useSynced(() => setSent((n) => n + 1));
  const [moment, setMoment] = useState<{ flui: FluiResponse; hatched: boolean }>();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let live = true;
    source.flui().then(
      (flui) => {
        if (!live) return;
        const seen = readSeen(source.owner);
        // Conta aberta pela primeira vez neste aparelho: a fase atual não é novidade.
        if (seen === undefined && source.signedIn) return saveSeen(source.owner, flui.stage);
        if (rank(flui.stage) > rank(seen ?? 'ovo')) {
          setMoment({ flui, hatched: (seen ?? 'ovo') === 'ovo' });
        }
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [source, sent]);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (element.showModal) element.showModal();
    else element.setAttribute('open', '');
  }, [moment]);

  if (!moment) return null;
  const { flui, hatched } = moment;
  const naming = hatched && !flui.name;
  const close = () => {
    saveSeen(source.owner, flui.stage);
    setMoment(undefined);
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    const parsed = parseFluiName(name, uiLocale());
    if (!parsed.ok) return setProblem(parsed.message);
    try {
      await source.rename(parsed.name);
    } catch {
      return setProblem(copy().naoDeuParaSalvarAgoraVoce);
    }
    close();
    onNamed?.();
  }

  return (
    <dialog ref={dialog} className="growth" aria-labelledby="growth-title" onClose={close}>
      <h2 id="growth-title">{hatched ? copy().oOvoAbriu : copy().seuFluiCresceu}</h2>
      <Companion stage={flui.stage} wearing={flui.wearing} />
      <p>{hatched ? copy().esteFilhoteESeu : copy().agoraE(stageLabels[flui.stage])}</p>
      {naming && (
        <form onSubmit={save}>
          <label htmlFor="growth-name">{copy().escolhaONomeDoFlui}</label>
          <input
            id="growth-name"
            autoComplete="off"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setProblem('');
            }}
          />
          <p role="alert">{problem}</p>
          <button type="submit" className="btn primary">
            {copy().salvarNome}
          </button>
        </form>
      )}
      <button type="button" className={naming ? 'link' : 'btn primary'} onClick={close}>
        {naming ? copy().pular : copy().continuar}
      </button>
    </dialog>
  );
}
