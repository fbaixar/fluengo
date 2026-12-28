import { Update } from './offline/Update.tsx';
import { copy } from './language/messages/ui.ts';
// Rotas. Cada tela é carregada sob demanda, para o pacote inicial ficar pequeno.
import { lazy, Suspense, type ComponentType } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { SessionProvider } from './data/session.tsx';
import { LanguageGate, LanguageProvider, useLanguage } from './language/LanguageProvider.tsx';
import { Page } from './ui/Page.tsx';
import { useTheme } from './ui/preferences.ts';
import { ScreenBoundary } from './ui/ScreenBoundary.tsx';
import { Failure } from './ui/States.tsx';
import { useScreen } from './ui/useScreen.ts';

const screen = <K extends string, P extends object>(
  load: () => Promise<Record<K, ComponentType<P>>>,
  name: K,
) =>
  lazy(async () => ({
    default: (await load())[name] as ComponentType<object>,
  })) as ComponentType<P>;

const Home = screen(() => import('./pages/Home.tsx'), 'Home');
const Languages = screen(() => import('./pages/Languages.tsx'), 'Languages');
const Course = screen(() => import('./pages/Course.tsx'), 'Course');
const LessonPage = screen(() => import('./pages/Lesson.tsx'), 'LessonPage');
const LessonAliasPage = screen(() => import('./pages/Lesson.tsx'), 'LessonAliasPage');
const Practice = lazy(() => import('./pages/Practice.tsx'));
const Review = lazy(() => import('./pages/Review.tsx'));
const Game = lazy(() => import('./pages/Game.tsx'));
const Placement = lazy(() => import('./pages/Placement.tsx'));
const Call = lazy(() => import('./pages/Call.tsx'));
const stories = () => import('./pages/Stories.tsx');
const StoriesPage = screen(stories, 'StoriesPage');
const StoryPage = screen(stories, 'StoryPage');
const nest = () => import('./pages/Nest.tsx');
const NestPage = screen(nest, 'NestPage');
const ShopPage = screen(nest, 'ShopPage');
const profile = () => import('./pages/Profile.tsx');
const ProfilePage = screen(profile, 'ProfilePage');
const LoginPage = screen(profile, 'LoginPage');
const RegisterPage = screen(profile, 'RegisterPage');
const ResetPage = screen(profile, 'ResetPage');
const AccountPage = screen(profile, 'AccountPage');

const Waiting = () => (
  <main className="narrow">
    <p role="status">{copy().carregando}</p>
  </main>
);

export function App() {
  // A chave por caminho monta a tela de novo: título, foco e estado recomeçam juntos.
  const { pathname } = useLocation();

  useTheme();
  return (
    <SessionProvider>
      <LanguageProvider pathname={pathname}>
        <AppContent pathname={pathname} />
      </LanguageProvider>
    </SessionProvider>
  );
}

/** Desenha a tela de novo quando o idioma muda, sem remontar o fluxo aberto. */
function AppContent({ pathname }: { pathname: string }) {
  useLanguage();
  return (
    <>
      <ScreenEffects />
      <Update />
      <LanguageGate>
        <ScreenBoundary path={pathname}>
          <Suspense fallback={<Waiting />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/idiomas" element={<Languages />} />
              <Route path="/curso/:courseId" element={<Course key={pathname} />} />
              <Route
                path="/curso/:courseId/licao/:lessonId"
                element={<LessonPage key={pathname} />}
              />
              <Route path="/licao/:lessonId" element={<LessonAliasPage key={pathname} />} />
              <Route path="/nivel/:courseId" element={<Placement key={pathname} />} />
              <Route path="/praticar" element={<Practice />} />
              <Route path="/praticar/revisao" element={<Review />} />
              <Route path="/praticar/jogo" element={<Game />} />
              <Route path="/conversa" element={<Call />} />
              <Route path="/historias" element={<StoriesPage />} />
              <Route path="/historias/:storyId" element={<StoryPage key={pathname} />} />
              <Route path="/ninho" element={<NestPage />} />
              <Route path="/ninho/loja" element={<ShopPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/perfil/:section" element={<AccountPage key={pathname} />} />
              <Route path="/entrar" element={<LoginPage />} />
              <Route path="/criar-conta" element={<RegisterPage />} />
              <Route path="/recuperar-senha" element={<ResetPage />} />
              <Route
                path="*"
                element={
                  <Page narrow nav={false}>
                    <Failure kind="not-found" />
                  </Page>
                }
              />
            </Routes>
          </Suspense>
        </ScreenBoundary>
      </LanguageGate>
    </>
  );
}

function ScreenEffects() {
  useScreen(useLocation().pathname);
  return null;
}
