import { uiLocale } from '../locale.ts';
const pt = {
  privacidade: 'Política de Privacidade',
  termos: 'Termos de Uso',
  emPreparacao: 'Este texto está em preparação e será publicado aqui.',
  aoContinuar: 'Ao continuar, você declara que tem 18 anos ou mais, aceita os',
  eLeu: 'e leu a',
  autoriza: '',
  tenho18: 'Tenho 18 anos ou mais',
  marque18: 'Para criar a conta, confirme que você tem 18 anos ou mais.',
  queroNovidades:
    'Quero receber novidades e ofertas do Fluengo por e-mail (opcional). O envio usa empresa dos Estados Unidos, para onde meus dados vão. Posso desmarcar no Perfil.',
  novidades: 'Novidades por e-mail',
  naoCarregouNovidades: 'Não deu para carregar esta escolha.',
};
const es: typeof pt = {
  privacidade: 'Política de Privacidad',
  termos: 'Términos de Uso',
  emPreparacao: 'Este texto está en preparación y se publicará aquí.',
  aoContinuar: 'Al continuar, declaras que tienes 18 años o más, aceptas los',
  eLeu: 'y leíste la',
  // A lei colombiana (1581 de 2012, art. 9) pede autorização antes da coleta.
  autoriza: ', y autorizas el tratamiento de tus datos como ella lo describe',
  tenho18: 'Tengo 18 años o más',
  marque18: 'Para crear la cuenta, confirma que tienes 18 años o más.',
  queroNovidades:
    'Quiero recibir novedades y ofertas de Fluengo por correo (opcional). El envío usa una empresa de Estados Unidos, adonde van mis datos. Puedo desmarcarlo en el Perfil.',
  novidades: 'Novedades por correo',
  naoCarregouNovidades: 'No se pudo cargar esta elección.',
};
export const en: typeof pt = {
  privacidade: 'Privacy Policy',
  termos: 'Terms of Use',
  emPreparacao: 'This text is being prepared and will be published here.',
  aoContinuar: 'By continuing, you confirm that you are 18 or older, accept the',
  eLeu: 'and have read the',
  autoriza: '',
  tenho18: 'I am 18 or older',
  marque18: 'To create an account, confirm that you are 18 or older.',
  queroNovidades:
    'I want to receive news and offers from Fluengo by email (optional). Sending uses a company in the United States, where my data goes. I can uncheck this in Profile.',
  novidades: 'News by email',
  naoCarregouNovidades: "Couldn't load this choice.",
};
export const copy = () => (uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt);
