// Carregando, erro e sem conexão, como no protótipo.
import { Link } from 'react-router';
import type { FailureKind } from '../api/client.ts';
import { Flui } from './Flui.tsx';
import { Title } from './Title.tsx';

export function Loading() {
  return (
    <>
      <Title passing>Preparando…</Title>
      <div className="speech" role="status">
        <Flui pose="pensando" />
        <div className="bubble">Já estamos chegando!</div>
      </div>
      <Link className="link" to="/">
        Cancelar
      </Link>
    </>
  );
}

const messages: Record<FailureKind, [title: string, text: string]> = {
  offline: ['Você está sem conexão', 'Confira a internet. Vamos tentar de novo quando ela voltar.'],
  'not-found': ['Página não encontrada', 'Esse endereço não existe ou saiu do ar.'],
  server: ['Não deu para abrir', 'O servidor não respondeu. Vamos tentar de novo?'],
  invalid: ['Não deu para abrir', 'A resposta veio diferente do esperado. Vamos tentar de novo?'],
};

export function Failure({ kind, retry }: { kind: FailureKind; retry?: () => void }) {
  const [title, text] = messages[kind];
  return (
    <>
      <Title>{title}</Title>
      <div className="speech" role="alert">
        <Flui pose="pensando" />
        <div className="bubble">{text}</div>
      </div>
      {retry && kind !== 'not-found' && (
        <button type="button" className="btn primary" onClick={retry}>
          Tentar de novo
        </button>
      )}
      <Link className="link" to="/">
        Voltar ao início
      </Link>
    </>
  );
}
