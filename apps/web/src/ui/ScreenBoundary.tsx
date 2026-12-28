import { copy } from '../language/messages/ui.ts';
// O pedaço de uma tela pode não chegar (sem rede, ou publicação nova em aba antiga). A navegação
// fica, e tentar de novo recarrega a página: o `lazy` guarda a falha, e um `import` que falhou nem
// sempre é refeito pelo navegador.
import { Component, type ReactNode } from 'react';
import { Page } from './Page.tsx';
import { Failure } from './States.tsx';

interface Props {
  /** Mudar de tela limpa a falha. */
  path: string;
  reload?: () => void;
  children: ReactNode;
}
type State = { failed: boolean; stillOffline: boolean };

export class ScreenBoundary extends Component<Props, State> {
  override state: State = { failed: false, stillOffline: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidUpdate(before: Props, was: State) {
    if (was.failed && before.path !== this.props.path)
      this.setState({ failed: false, stillOffline: false });
  }

  /** Só recarrega se o site responder: recarregar sem rede trocaria a tela pelo erro do navegador. */
  retry = async () => {
    this.setState({ stillOffline: false });
    try {
      const response = await fetch(window.location.href, { method: 'HEAD', cache: 'no-store' });
      if (!response.ok) throw new Error(copy().semResposta);
    } catch {
      return this.setState({ stillOffline: true });
    }
    (this.props.reload ?? (() => window.location.reload()))();
  };

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Page narrow>
        <Failure
          kind={navigator.onLine === false ? 'offline' : 'server'}
          retry={() => void this.retry()}
        />
        {this.state.stillOffline && <p role="status">{copy().aindaSemConexaoTenteDeNovo}</p>}
      </Page>
    );
  }
}
