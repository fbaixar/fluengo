import { Route, Routes, useLocation } from 'react-router';
import { Course } from './pages/Course.tsx';
import { Home } from './pages/Home.tsx';
import { Languages } from './pages/Languages.tsx';
import { LessonPage } from './pages/Lesson.tsx';
import { Page } from './ui/Page.tsx';
import { Failure } from './ui/States.tsx';

export function App() {
  // A chave por caminho monta a tela de novo: título, foco e estado recomeçam juntos.
  const { pathname } = useLocation();
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/idiomas" element={<Languages />} />
      <Route path="/curso/:courseId" element={<Course key={pathname} />} />
      <Route path="/curso/:courseId/licao/:lessonId" element={<LessonPage key={pathname} />} />
      <Route
        path="*"
        element={
          <Page narrow>
            <Failure kind="not-found" />
          </Page>
        }
      />
    </Routes>
  );
}
