import { copy } from '../language/messages/offline.ts';
import { useEffect, useState } from 'react';
import type { CourseDetail } from '@fluengo/contracts';
import { api } from '../api/client.ts';
import { catalog } from './cache.ts';

type Unit = CourseDetail['units'][number];
const path = (id: string) => '/api/lessons/' + encodeURIComponent(id);
export function Downloads({ unit, course }: { unit: Unit | undefined; course: string }) {
  if (!import.meta.env.PROD || !unit || !('caches' in window) || !('serviceWorker' in navigator))
    return null;
  return <UnitFiles key={unit.id} unit={unit} course={course} />;
}

function UnitFiles({ unit, course }: { unit: Unit; course: string }) {
  const [controlled, setControlled] = useState(!!navigator.serviceWorker.controller);
  useEffect(() => {
    const check = () => setControlled(!!navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', check);
    check();
    return () => navigator.serviceWorker.removeEventListener('controllerchange', check);
  }, []);
  const [saved, setSaved] = useState<number[]>([]);
  const [bytes, setBytes] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function inspect() {
    const cache = await caches.open(catalog);
    const files = await Promise.all(
      unit.lessons.map(
        async (lesson) => (await (await cache.match(path(lesson.id)))?.blob())?.size ?? 0,
      ),
    );
    const numbers = files.flatMap((size, i) => (size ? [i + 1] : []));
    setBytes(files.reduce((a, b) => a + b, 0));
    setSaved(numbers);
    return (
      numbers.length === unit.lessons.length && !!(await cache.match('/api/courses/' + course))
    );
  }
  useEffect(() => {
    void inspect().catch(() => setNotice(copy().armazenamentoIndisponivel));
  }, [unit]);
  if (!controlled)
    return (
      <p className="ff-note" role="status">
        {copy().downloadsIndisponiveisAteAInstalacaoTerminar}
      </p>
    );
  async function change(remove: boolean) {
    setBusy(true);
    setNotice('');
    try {
      const cache = await caches.open(catalog);
      if (!remove) await api.course(course);
      // Uma lição por vez, sem multiplicar o uso de memória.
      await unit.lessons.reduce(async (previous, lesson) => {
        await previous;
        if (remove) await cache.delete(path(lesson.id));
        else await api.lesson(lesson.id);
      }, Promise.resolve());
      if (!(await inspect()) && !remove) setNotice(copy().downloadIncompletoLibereEspacoETente);
    } catch {
      await inspect().catch(() => undefined);
      setNotice(copy().confiraAConexaoEOEspaco);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ff-note">
      <span role="status">
        {busy
          ? copy().aguarde
          : notice ||
            (saved.length
              ? copy().semConexaoLicoesKB(saved.join(', '), Math.ceil(bytes / 1024))
              : copy().estudeSemConexao)}
      </span>{' '}
      {saved.length < unit.lessons.length && (
        <button className="link" disabled={busy} onClick={() => void change(false)}>
          {copy().baixarUnidade} {unit.order}
        </button>
      )}{' '}
      {!!saved.length && (
        <button className="link" disabled={busy} onClick={() => void change(true)}>
          {copy().apagarDownloads}
        </button>
      )}
    </div>
  );
}
