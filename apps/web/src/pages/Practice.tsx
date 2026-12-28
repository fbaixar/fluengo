import { courseTitle } from '../pages/levels.ts';
import { copy } from '../language/messages/pages.ts';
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
        <Page narrow action={<CourseSwitch course={course} title={courseTitle(detail.course)} />}>
          <Title>{copy().praticar}</Title>
          <div className="list">
            <Link to="/praticar/revisao">
              <div className="badge">
                <Icon name="praticar" />
              </div>
              <span>
                {copy().revisaoDoDia}
                <p>{copy().relembreAsPalavrasNaHoraCerta}</p>
              </span>
              <Icon name="arrow" />
            </Link>
            <Link to="/praticar/jogo">
              <div className="badge">
                <Icon name="voz" />
              </div>
              <span>
                {copy().ligarPares}
                <p>{copy().umJogoComOQueVoce}</p>
              </span>
              <Icon name="arrow" />
            </Link>
            <Link to={`/nivel/${course}`}>
              <div className="badge">
                <Icon name="trilha" />
              </div>
              <span>
                {copy().testeDeNivel}
                <p>{copy().opcionalParaEscolherPorOndeComecar}</p>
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
