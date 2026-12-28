import { copy } from '../language/messages/ui.ts';
// Carregando, erro e sem conexão, como no protótipo.
import { Link } from 'react-router';
import type { FailureKind } from '../api/client.ts';
import { Flui } from './Flui.tsx';
import { Title } from './Title.tsx';

export function Loading() {
  return (
    <>
      <Title passing>{copy().preparando}</Title>
      <div className="speech" role="status">
        <Flui pose="pensando" />
        <div className="bubble">{copy().jaEstamosChegando}</div>
      </div>
      <Link className="link" to="/">
        {copy().cancelar}
      </Link>
    </>
  );
}

const messages = (): Record<FailureKind, [title: string, text: string]> => ({
  offline: [copy().voceEstaSemConexao, copy().confiraAInternetVamosTentarDe],
  'not-found': [copy().paginaNaoEncontrada, copy().esseEnderecoNaoExisteOuSaiu],
  server: [copy().naoDeuParaAbrir, copy().oServidorNaoRespondeuVamosTentar],
  invalid: [copy().naoDeuParaAbrir, copy().aRespostaVeioDiferenteDoEsperado],
});

export function Failure({ kind, retry }: { kind: FailureKind; retry?: () => void }) {
  const [title, text] = messages()[kind];
  return (
    <>
      <Title>{title}</Title>
      <div className="speech" role="alert">
        <Flui pose="pensando" />
        <div className="bubble">{text}</div>
      </div>
      {retry && kind !== 'not-found' && (
        <button type="button" className="btn primary" onClick={retry}>
          {copy().tentarDeNovo}
        </button>
      )}
      <Link className="link" to="/">
        {copy().voltarAoInicio}
      </Link>
    </>
  );
}
