import { uiLocale } from '../locale.ts';
const pt = {
  conviteGratis: 'Criar conta grátis',
  beneficio: 'Guarde seu progresso e continue após as 2 lições grátis.',
  fecharConvite: 'Fechar convite',
  licaoTitulo: 'Crie sua conta para continuar',
  licaoTexto:
    'As duas primeiras lições de cada idioma são livres. Com uma conta grátis você segue a trilha, e o que já fez vai junto.',
  historiaTitulo: 'Crie sua conta para ler',
  historiaTexto: 'As histórias são de quem tem conta. É grátis, e o que você já fez vai junto.',
  revisaoTitulo: 'Crie sua conta para revisar',
  revisaoTexto:
    'Com uma conta grátis, o Flui lembra das palavras na hora certa. O que você já fez vai junto.',
  conversaTitulo: 'Crie sua conta para conversar',
  conversaTexto:
    'A conversa com o Flui é de quem tem conta. É grátis, e o que você já fez vai junto.',
  criarConta: 'Criar conta grátis',
  jaTenho: 'Já tenho uma conta',
  voltarTrilha: 'Voltar à trilha',
  voltarHistorias: 'Voltar às histórias',
  voltarPraticar: 'Voltar a praticar',
};
const es: typeof pt = {
  conviteGratis: 'Crear mi cuenta gratis',
  beneficio: 'Guarda tu progreso y sigue después de las 2 lecciones gratis.',
  fecharConvite: 'Cerrar invitación',
  licaoTitulo: 'Crea tu cuenta para continuar',
  licaoTexto:
    'Las dos primeras lecciones de cada idioma son libres. Con una cuenta gratis sigues la ruta, y lo que ya hiciste va contigo.',
  historiaTitulo: 'Crea tu cuenta para leer',
  historiaTexto:
    'Las historias son para quienes tienen cuenta. Es gratis, y lo que ya hiciste va contigo.',
  revisaoTitulo: 'Crea tu cuenta para repasar',
  revisaoTexto:
    'Con una cuenta gratis, Flui te recuerda las palabras en el momento justo. Lo que ya hiciste va contigo.',
  conversaTitulo: 'Crea tu cuenta para conversar',
  conversaTexto:
    'La conversación con Flui es para quienes tienen cuenta. Es gratis, y lo que ya hiciste va contigo.',
  criarConta: 'Crear cuenta gratis',
  jaTenho: 'Ya tengo una cuenta',
  voltarTrilha: 'Volver a la ruta',
  voltarHistorias: 'Volver a las historias',
  voltarPraticar: 'Volver a practicar',
};
export const en: typeof pt = {
  conviteGratis: 'Create a free account',
  beneficio: 'Save your progress and keep going after the 2 free lessons.',
  fecharConvite: 'Close invitation',
  licaoTitulo: 'Create your account to continue',
  licaoTexto:
    'The first two lessons in each language are free. With a free account you can follow the path, and what you have already done comes with you.',
  historiaTitulo: 'Create your account to read',
  historiaTexto:
    'Stories are for people with an account. It is free, and what you have already done comes with you.',
  revisaoTitulo: 'Create your account to review',
  revisaoTexto:
    'With a free account, Flui reminds you of words at just the right time. What you have already done comes with you.',
  conversaTitulo: 'Create your account to talk',
  conversaTexto:
    'Talking with Flui is for people with an account. It is free, and what you have already done comes with you.',
  criarConta: 'Create a free account',
  jaTenho: 'I already have an account',
  voltarTrilha: 'Back to the path',
  voltarHistorias: 'Back to stories',
  voltarPraticar: 'Back to practice',
};
export const copy = () => (uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt);
