import type { ReactNode } from 'react';
import { Link } from 'react-router';
import logoDark from '../assets/logo-escuro.svg';
import logo from '../assets/logo.svg';
import { HeaderControls } from './HeaderControls.tsx';

interface Props {
  children: ReactNode;
  narrow?: boolean;
  home?: string;
  /** Ação à direita do cabeçalho, antes de efeitos e tema. */
  action?: ReactNode;
}

export function Page({ children, narrow, home = '/', action }: Props) {
  return (
    <>
      <a className="skip" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header>
        <div className="bar">
          <Link className="logo" to={home}>
            <img src={logo} alt="Fluengo" />
            <img src={logoDark} alt="Fluengo" />
          </Link>
          <div className="row">
            {action}
            <HeaderControls />
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className={narrow ? 'narrow' : undefined}>
        {children}
      </main>
    </>
  );
}
