import { Update } from './offline/Update.tsx';
import { copy } from './language/messages/ui.ts';
// Rotas. Cada tela é carregada sob demanda, para o pacote inicial ficar pequeno.
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { ActivityGate } from './connection/ConnectionGate.tsx';
import { ConnectionProvider, useConnection } from './connection/ConnectionProvider.tsx';
import { ConnectingScreen, OfflineScreen } from './connection/ConnectionScreen.tsx';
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
const RankingPage = lazy(() => import('./pages/Ranking.tsx'));
const legal = () => import('./pages/Legal.tsx');
const PrivacyPolicyPage = screen(legal, 'PrivacyPolicyPage');
const TermsPage = screen(legal, 'TermsPage');
const admin = () => import('./pages/Admin.tsx');
const AdminPage = screen(admin, 'AdminPage');

const Waiting = () => (
  <main className="narrow">
    <p role="status">{copy().carregando}</p>
  </main>
);

function AppGate() {
  const { status } = useConnection();
  const [entered, setEntered] = useState(status === 'online');
  useTheme();
  useEffect(() => {
    if (status === 'online') setEntered(true);
  }, [status]);
  if (!entered && status === 'checking') return <ConnectingScreen />;
  if (!entered && (status === 'offline' || status === 'server')) return <OfflineScreen />;
  return <AppRoutes />;
}

function AppRoutes() {
  // A chave por caminho monta a tela de novo: título, foco e estado recomeçam juntos.
  const { pathname } = useLocation();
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
                element={
                  <ActivityGate>
                    <LessonPage key={pathname} />
                  </ActivityGate>
                }
              />
              <Route
                path="/licao/:lessonId"
                element={
                  <ActivityGate>
                    <LessonAliasPage key={pathname} />
                  </ActivityGate>
                }
              />
              <Route
                path="/nivel/:courseId"
                element={
                  <ActivityGate>
                    <Placement key={pathname} />
                  </ActivityGate>
                }
              />
              <Route path="/praticar" element={<Practice />} />
              <Route
                path="/praticar/revisao"
                element={
                  <ActivityGate>
                    <Review />
                  </ActivityGate>
                }
              />
              <Route
                path="/praticar/jogo"
                element={
                  <ActivityGate>
                    <Game />
                  </ActivityGate>
                }
              />
              <Route path="/conversa" element={<Call />} />
              <Route path="/historias" element={<StoriesPage />} />
              <Route
                path="/historias/:storyId"
                element={
                  <ActivityGate>
                    <StoryPage key={pathname} />
                  </ActivityGate>
                }
              />
              <Route path="/ninho" element={<NestPage />} />
              <Route
                path="/ninho/loja"
                element={
                  <ActivityGate>
                    <ShopPage />
                  </ActivityGate>
                }
              />
              <Route path="/ranking" element={<RankingPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/perfil/:section" element={<AccountPage key={pathname} />} />
              <Route path="/entrar" element={<LoginPage />} />
              <Route path="/criar-conta" element={<RegisterPage />} />
              <Route path="/recuperar-senha" element={<ResetPage />} />
              <Route path="/privacidade" element={<PrivacyPolicyPage />} />
              <Route path="/termos" element={<TermsPage />} />
              <Route path="/admin" element={<AdminPage />} />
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

export function App() {
  return (
    <ConnectionProvider>
      <AppGate />
    </ConnectionProvider>
  );
}
