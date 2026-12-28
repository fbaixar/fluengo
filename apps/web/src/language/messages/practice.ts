import { uiLocale, formatValue, plural } from '../locale.ts';
const pt = {
  mensagemInicial: 'Oi! Escolha um lugar da floresta para praticar.',
  revisaoTitulo: 'Revisão do dia',
  revisaoTexto: 'Relembre as palavras na hora certa.',
  revisaoFoco: 'Vamos revisar o que você já aprendeu?',
  revisaoToque: 'Boa! Revisar é lembrar na hora certa.',
  paresTitulo: 'Ligar pares',
  paresTexto: 'Um jogo com o que você já estudou.',
  paresFoco: 'Que tal ligar as palavras que combinam?',
  paresToque: 'Vamos jogar!',
  nivelTitulo: 'Teste de nível',
  nivelTexto: 'Opcional, para escolher por onde começar.',
  nivelFoco: 'Quer descobrir por onde começar?',
  nivelToque: 'Pronto para descobrir seu nível?',
  conversaFoco: 'Vamos conversar um pouco?',
  conversaToque: 'Vamos conversar!',
  cenaRotulo: 'Clareira de prática na floresta',
  lugaresRotulo: 'Lugares para praticar',
  vencendo: (n: number) =>
    `${formatValue(n)} ${plural(n, 'revisão vencendo', 'revisões vencendo')}`,
};
const es: typeof pt = {
  mensagemInicial: '¡Hola! Elige un lugar del bosque para practicar.',
  revisaoTitulo: 'Repaso del día',
  revisaoTexto: 'Recuerda las palabras en el momento justo.',
  revisaoFoco: '¿Repasamos lo que ya aprendiste?',
  revisaoToque: '¡Bien! Repasar es recordar en el momento justo.',
  paresTitulo: 'Unir pares',
  paresTexto: 'Juega con lo que ya estudiaste.',
  paresFoco: '¿Qué tal unir las palabras que van juntas?',
  paresToque: '¡Vamos a jugar!',
  nivelTitulo: 'Prueba de nivel',
  nivelTexto: 'Es opcional y te ayuda a elegir por dónde empezar.',
  nivelFoco: '¿Quieres descubrir por dónde empezar?',
  nivelToque: '¿Listo para descubrir tu nivel?',
  conversaFoco: '¿Conversamos un poco?',
  conversaToque: '¡Vamos a conversar!',
  cenaRotulo: 'Claro de práctica en el bosque',
  lugaresRotulo: 'Lugares para practicar',
  vencendo: (n: number) =>
    `${formatValue(n)} ${plural(n, 'repaso pendiente', 'repasos pendientes')}`,
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
