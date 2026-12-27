// Cabeçalho e navegação fixa. Cada tela traz o próprio <main>.
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import logoDark from '../assets/logo-escuro.svg';
import logo from '../assets/logo.svg';
import { guestStore } from '../storage/guest.ts';
import { Growth } from './Growth.tsx';
import { HeaderControls } from './HeaderControls.tsx';
import { Icon } from './Icon.tsx';
import { SyncNotice } from './SyncNotice.tsx';

export interface ShellProps {
  children: ReactNode;
  home?: string;
  /** Ação à direita do cabeçalho, antes de efeitos e tema. */
  action?: ReactNode;
  /** `false` nas telas de atividade, que têm a própria saída. */
  nav?: boolean;
  /** Muda para redesenhar o que depende do nome escolhido no momento de crescer. */
  onNamed?: (() => void) | undefined;
}

export function Shell({ children, home = '/', action, nav = true, onNamed }: ShellProps) {
  const course = guestStore.course();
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
      {nav && (
        <nav aria-label="Principal">
          <NavLink to={course ? `/curso/${course}` : '/idiomas'}>
            <Icon name="trilha" />
            Trilha
          </NavLink>
          <NavLink to="/praticar">
            <Icon name="praticar" />
            Praticar
          </NavLink>
          <NavLink to="/historias">
            <Icon name="historia" />
            Histórias
          </NavLink>
          <NavLink to="/ninho">
            <Icon name="ninho" />
            Ninho
          </NavLink>
          <NavLink to="/perfil">
            <Icon name="perfil" />
            Perfil
          </NavLink>
        </nav>
      )}
      {nav && <SyncNotice />}
      {children}
      {nav && <Growth {...(onNamed && { onNamed })} />}
    </>
  );
}
