import { courseTitle } from '../pages/levels.ts';
import { copy } from '../language/messages/pages.ts';
import { Link } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { isCourseForAudience } from '../language/language.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
import { Flui } from '../ui/Flui.tsx';
import { Page } from '../ui/Page.tsx';
import { Failure } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';

export function Languages() {
  const { locale } = useLanguage();
  const audience = locale ?? 'pt-BR';
  const { resource, retry } = useResource(`courses:${audience}`, () => api.courses(audience));
  const courses =
    resource.status === 'ready'
      ? resource.data.courses.filter((course) => isCourseForAudience(course, audience))
      : [];
  return (
    <Page narrow nav={false}>
      <Title>{copy().oQueVoceQuerAprender}</Title>
      {resource.status === 'loading' ? (
        <p role="status">{copy().carregando}</p>
      ) : resource.status === 'failed' ? (
        <Failure kind={resource.kind} retry={retry} />
      ) : (
        <>
          <div className="speech">
            <Flui pose="acenando" />
            <div className="bubble">{copy().vocePodeTrocarQuandoQuiser}</div>
          </div>
          {courses.map((course) => (
            <Link key={course.id} className="btn" to={`/curso/${course.id}`}>
              {courseTitle(course)}
            </Link>
          ))}
        </>
      )}
    </Page>
  );
}
