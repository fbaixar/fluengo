import { Link } from 'react-router';
import { Flui } from '../ui/Flui.tsx';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';

export function Languages() {
  return (
    <Page narrow nav={false}>
      <Title>O que você quer aprender?</Title>
      <div className="speech">
        <Flui pose="acenando" />
        <div className="bubble">Você pode trocar quando quiser.</div>
      </div>
      <Link className="btn" to="/curso/en">
        Inglês · Estados Unidos
      </Link>
      <Link className="btn" to="/curso/es-CO">
        Espanhol · Colômbia
      </Link>
    </Page>
  );
}
