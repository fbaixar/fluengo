import { uiLocale } from '../locale.ts';
const pt = {
  privacidade: 'Política de Privacidade',
  termos: 'Termos de Uso',
  emPreparacao: 'Este texto está em preparação e será publicado aqui.',
  aoCriar: 'Ao criar a conta, você declara que tem 18 anos ou mais, aceita os',
  eLeu: 'e leu a',
};
const es: typeof pt = {
  privacidade: 'Política de Privacidad',
  termos: 'Términos de Uso',
  emPreparacao: 'Este texto está en preparación y se publicará aquí.',
  aoCriar: 'Al crear la cuenta, declaras que tienes 18 años o más, aceptas los',
  eLeu: 'y leíste la',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
