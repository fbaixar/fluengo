import { uiLocale } from '../locale.ts';
const pt = {
  privacidade: 'Política de Privacidade',
  termos: 'Termos de Uso',
  emPreparacao: 'Este texto está em preparação e será publicado aqui.',
  aoContinuar: 'Ao continuar, você declara que tem 18 anos ou mais, aceita os',
  eLeu: 'e leu a',
  autoriza: '',
};
const es: typeof pt = {
  privacidade: 'Política de Privacidad',
  termos: 'Términos de Uso',
  emPreparacao: 'Este texto está en preparación y se publicará aquí.',
  aoContinuar: 'Al continuar, declaras que tienes 18 años o más, aceptas los',
  eLeu: 'y leíste la',
  // A lei colombiana (1581 de 2012, art. 9) pede autorização antes da coleta.
  autoriza: ', y autorizas el tratamiento de tus datos como ella lo describe',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
