import { Link } from 'react-router';
import { CallEntry } from '../call/CallEntry.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';
import { CourseSwitch, WithCourse } from './useCourse.tsx';

export default function Practice() {
  return (
    <WithCourse>
      {(course, detail) => (
        <Page narrow action={<CourseSwitch course={course} title={detail.course.title} />}>
          <Title>Praticar</Title>
          <div className="list">
            <Link to="/praticar/revisao">
              <div className="badge">
                <Icon name="praticar" />
              </div>
              <span>
                Revisão do dia<p>Relembre as palavras na hora certa.</p>
              </span>
              <Icon name="arrow" />
            </Link>
            <Link to="/praticar/jogo">
              <div className="badge">
                <Icon name="voz" />
              </div>
              <span>
                Ligar pares<p>Um jogo com o que você já estudou.</p>
              </span>
              <Icon name="arrow" />
            </Link>
            <Link to={`/nivel/${course}`}>
              <div className="badge">
                <Icon name="trilha" />
              </div>
              <span>
                Teste de nível<p>Opcional, para escolher por onde começar.</p>
              </span>
              <Icon name="arrow" />
            </Link>
            <CallEntry />
          </div>
        </Page>
      )}
    </WithCourse>
  );
}
