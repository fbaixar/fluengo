// Telas que dependem do idioma: usam o escolhido, ou pedem a escolha.
import type { CourseId } from '@fluengo/contracts';
import type { ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { guestStore } from '../storage/guest.ts';
import { Icon } from '../ui/Icon.tsx';
import { courseName } from './levels.ts';

export function CourseSwitch({ course }: { course: CourseId | undefined }) {
  return (
    <Link className="link" to="/idiomas">
      {course ? courseName[course] : 'Idioma'}
      <Icon name="down" />
      <span className="sr-only">, trocar idioma</span>
    </Link>
  );
}

export function WithCourse({ children }: { children: (course: CourseId) => ReactNode }) {
  const course = guestStore.course();
  return course ? children(course) : <Navigate to="/idiomas" replace />;
}
