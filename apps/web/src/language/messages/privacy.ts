import { uiLocale } from '../locale.ts';
const pt = {
  privacidade: 'Privacidade',
  privacidadeResumo: 'O que é guardado e o que você aceita',
  oQueFicaGuardado: 'O que fica guardado',
  guardadoAparelho:
    'Um código sorteado identifica este navegador. Não usamos impressão digital do aparelho nem identificador de publicidade.',
  guardadoProgresso:
    'Lições, respostas, revisões, histórias, metas e o seu Flui ficam no servidor, para continuar de onde você parou.',
  guardadoSemConta:
    'Sem conta, o progresso fica ligado só a este navegador e é apagado depois de 180 dias sem uso. Com conta, guardamos também o seu e-mail.',
  comunidade: 'Comunidade',
  comunidadeMostra:
    'Se você aceitar aparecer no ranking e nas dúvidas, os outros veem o nome do seu Flui, o ID público FL-XXXXXX, o país que você escolher e os seus selos. Seu e-mail, nome real e id interno nunca aparecem.',
  comunidadeGuarda:
    'A comunidade guarda com a sua conta as perguntas e respostas que você publicar. Ao desligar a participação, você sai do ranking na hora e o que já publicou aparece sem autor. Você pode ligar e desligar quando quiser em Perfil.',
  suasEscolhas: 'Suas escolhas',
  voceDecide: 'Você decide',
  tudoFunciona: 'Tudo continua funcionando sem aceitar nada. Dá para mudar depois em Perfil.',
  estatistica: 'Estatística de uso',
  estatisticaTexto:
    'Contar os dias de uso, os cursos e as lições concluídas deste navegador, para melhorar o Fluengo.',
  publicidade: 'Publicidade personalizada',
  publicidadeTexto:
    'Hoje não há anúncios. Se um dia houver, poderão usar dados deste navegador para escolher o que mostrar.',
  salvarEscolhas: 'Salvar escolhas',
  continuarSemAceitar: 'Continuar sem aceitar',
  salvando: 'Salvando…',
  escolhasSalvas: 'Escolhas salvas.',
  naoDeuParaSalvar: 'Não deu para salvar agora.',
  naoDeuParaCarregar: 'Não deu para carregar.',
  tentarDeNovo: 'Tentar de novo',
  carregando: 'Carregando…',
  aparelhos: 'Aparelhos',
  aparelhosResumo: 'Onde a sua conta está aberta',
  navegador: 'Navegador',
  celularAndroid: 'Celular Android',
  esteAparelho: 'Este aparelho',
  vistoEm: (date: string) => `Usado pela última vez em ${date}`,
  desconectar: 'Desconectar',
  confirmar: 'Confirmar',
  cancelar: 'Cancelar',
  desconectarOutro: 'A conta será fechada nesse aparelho.',
  desconectarEste: 'Você sairá da conta neste navegador.',
  desconectando: 'Desconectando…',
  naoDeuParaDesconectar: 'Não deu para desconectar agora.',
};
const es: typeof pt = {
  privacidade: 'Privacidad',
  privacidadeResumo: 'Qué se guarda y qué aceptas',
  oQueFicaGuardado: 'Qué se guarda',
  guardadoAparelho:
    'Un código al azar identifica este navegador. No usamos huella digital del dispositivo ni identificador publicitario.',
  guardadoProgresso:
    'Las lecciones, respuestas, repasos, historias, metas y tu Flui quedan en el servidor, para seguir donde quedaste.',
  guardadoSemConta:
    'Sin cuenta, el progreso queda ligado solo a este navegador y se borra después de 180 días sin uso. Con cuenta, guardamos también tu correo.',
  comunidade: 'Comunidad',
  comunidadeMostra:
    'Si aceptas aparecer en el ranking y en las preguntas, los demás ven el nombre de tu Flui, el ID público FL-XXXXXX, el país que elijas y tus sellos. Tu correo, nombre real e id interno nunca aparecen.',
  comunidadeGuarda:
    'La comunidad guarda con tu cuenta las preguntas y respuestas que publiques. Si desactivas tu participación, sales del ranking al momento y lo que ya publicaste aparece sin autor. Puedes activarla y desactivarla cuando quieras en tu Perfil.',
  suasEscolhas: 'Tus decisiones',
  voceDecide: 'Tú decides',
  tudoFunciona: 'Todo sigue funcionando sin aceptar nada. Puedes cambiarlo después en Perfil.',
  estatistica: 'Estadística de uso',
  estatisticaTexto:
    'Contar los días de uso, los cursos y las lecciones terminadas de este navegador, para mejorar Fluengo.',
  publicidade: 'Publicidad personalizada',
  publicidadeTexto:
    'Hoy no hay anuncios. Si algún día los hay, podrán usar datos de este navegador para elegir qué mostrar.',
  salvarEscolhas: 'Guardar decisiones',
  continuarSemAceitar: 'Seguir sin aceptar',
  salvando: 'Guardando…',
  escolhasSalvas: 'Decisiones guardadas.',
  naoDeuParaSalvar: 'No se pudo guardar ahora.',
  naoDeuParaCarregar: 'No se pudo cargar.',
  tentarDeNovo: 'Intentar de nuevo',
  carregando: 'Cargando…',
  aparelhos: 'Dispositivos',
  aparelhosResumo: 'Dónde está abierta tu cuenta',
  navegador: 'Navegador',
  celularAndroid: 'Celular Android',
  esteAparelho: 'Este dispositivo',
  vistoEm: (date: string) => `Usado por última vez el ${date}`,
  desconectar: 'Desconectar',
  confirmar: 'Confirmar',
  cancelar: 'Cancelar',
  desconectarOutro: 'La cuenta se cerrará en ese dispositivo.',
  desconectarEste: 'Saldrás de la cuenta en este navegador.',
  desconectando: 'Desconectando…',
  naoDeuParaDesconectar: 'No se pudo desconectar ahora.',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
