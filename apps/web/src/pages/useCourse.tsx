import { copy } from '../language/messages/pages.ts';
// Telas que dependem do curso: esperam a decisão de público antes de buscar ou mostrar conteúdo.
import type { CourseDetail, CourseId, LearnerLocale } from '@fluengo/contracts';
import { useCallback, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { italianUiEnabled, italianEnabled } from '../language/device.ts';
import { isCourseForAudience } from '../language/language.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
import { WrongAudience } from '../language/WrongAudience.tsx';
import { guestStore } from '../storage/guest.ts';
import { Icon } from '../ui/Icon.tsx';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { courseName } from './levels.ts';

export function CourseSwitch({
  course,
  title,
}: {
  course: CourseId | undefined;
  title?: string | undefined;
}) {
  const hiddenItalian = course?.endsWith('-it')
    ? !italianUiEnabled()
    : course === 'it' || course === 'it-es' || course === 'it-en'
      ? !italianEnabled()
      : false;
  const name = title ?? (course && !hiddenItalian ? courseName[course] : copy().idioma);
  return (
    <Link className="link" to="/idiomas">
      <span className="course-name">{name}</span>
      <Icon name="down" />
      <span className="sr-only">{copy().trocarIdioma}</span>
    </Link>
  );
}

export type CourseAccess =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'failed'; kind: 'offline' | 'not-found' | 'server' | 'invalid'; retry: () => void }
  | {
      status: 'wrong';
      detail: CourseDetail;
      current: LearnerLocale;
      switchLanguage: (locale: LearnerLocale) => void;
      seeCourses: () => void;
    }
  | { status: 'ready'; detail: CourseDetail };

export function useCourseAccess(courseId: CourseId | undefined, enabled = true): CourseAccess {
  const { locale, setLocale } = useLanguage();
  const navigate = useNavigate();
  const active = enabled ? courseId : undefined;
  const { resource, retry } = useResource<CourseDetail | undefined>(
    `course-access:${active ?? 'none'}`,
    () => (active ? api.course(active) : Promise.resolve(undefined)),
  );
  const switchLanguage = useCallback((next: LearnerLocale) => setLocale(next), [setLocale]);
  const seeCourses = useCallback(() => void navigate('/idiomas'), [navigate]);

  if (!courseId || !enabled) return { status: 'none' };
  if (!locale) return { status: 'loading' };
  if (resource.status === 'loading') return { status: 'loading' };
  if (resource.status === 'failed') return { status: 'failed', kind: resource.kind, retry };
  const detail = resource.data;
  if (!detail) {
    return {
      status: 'failed',
      kind: 'not-found',
      retry,
    };
  }
  if (!isCourseForAudience(detail.course, locale)) {
    return { status: 'wrong', detail, current: locale, switchLanguage, seeCourses };
  }
  return { status: 'ready', detail };
}

export function WrongAudienceNotice({
  access,
}: {
  access: Extract<CourseAccess, { status: 'wrong' }>;
}) {
  return (
    <WrongAudience
      current={access.current}
      courseFrom={access.detail.course.from}
      onSwitchLanguage={access.switchLanguage}
      onSeeMyCourses={access.seeCourses}
    />
  );
}

export function WithCourse({
  children,
}: {
  children: (course: CourseId, detail: CourseDetail) => ReactNode;
}) {
  const course = guestStore.course();
  const access = useCourseAccess(course);
  if (!course) return <Navigate to="/idiomas" replace />;
  if (access.status === 'loading') {
    return (
      <Page narrow>
        <Loading />
      </Page>
    );
  }
  if (access.status === 'failed') {
    return (
      <Page narrow>
        <Failure kind={access.kind} retry={access.retry} />
      </Page>
    );
  }
  if (access.status === 'wrong') {
    return (
      <Page narrow>
        <WrongAudienceNotice access={access} />
      </Page>
    );
  }
  if (access.status !== 'ready') return null;
  return children(course, access.detail);
}

/** Para telas que funcionam com ou sem curso em estado (ninho, loja, perfil). */
export function OptionalCourseGate({
  course,
  children,
  page = true,
}: {
  course: CourseId | undefined;
  children: ReactNode;
  page?: boolean;
}) {
  const access = useCourseAccess(course);
  if (!course || access.status === 'none') return <>{children}</>;
  if (access.status === 'loading') {
    return page ? (
      <Page narrow>
        <Loading />
      </Page>
    ) : (
      <Loading />
    );
  }
  if (access.status === 'failed') {
    return page ? (
      <Page narrow>
        <Failure kind={access.kind} retry={access.retry} />
      </Page>
    ) : (
      <Failure kind={access.kind} retry={access.retry} />
    );
  }
  if (access.status === 'wrong') {
    return page ? (
      <Page narrow>
        <WrongAudienceNotice access={access} />
      </Page>
    ) : (
      <WrongAudienceNotice access={access} />
    );
  }
  return <>{children}</>;
}
