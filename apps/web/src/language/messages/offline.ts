import { uiLocale, formatValue } from '../locale.ts';
const pt = {
  armazenamentoIndisponivel: 'Armazenamento indisponível.',
  downloadsIndisponiveisAteAInstalacaoTerminar:
    'Downloads indisponíveis até a instalação terminar. Confira a conexão e o espaço livre.',
  downloadIncompletoLibereEspacoETente: 'Download incompleto. Libere espaço e tente de novo.',
  confiraAConexaoEOEspaco: 'Confira a conexão e o espaço disponível.',
  aguarde: 'Aguarde…',
  semConexaoLicoesKB: (v0: string | number, v1: string | number) =>
    `Sem conexão: lições ${formatValue(v0)} · ≈ ${formatValue(v1)} KB`,
  estudeSemConexao: 'Estude sem conexão',
  baixarUnidade: (order: number) => `Baixar unidade ${formatValue(order)}`,
  apagarDownloads: 'Apagar downloads',
  novaVersaoDisponivel: 'Nova versão disponível.',
  atualizarAgora: 'Atualizar agora',
};
const es: typeof pt = {
  armazenamentoIndisponivel: 'Almacenamiento no disponible.',
  downloadsIndisponiveisAteAInstalacaoTerminar:
    'Podrás descargar al terminar la instalación. Revisa tu conexión y el espacio libre.',
  downloadIncompletoLibereEspacoETente: 'Descarga incompleta. Libera espacio e inténtalo de nuevo.',
  confiraAConexaoEOEspaco: 'Revisa tu conexión y el espacio disponible.',
  aguarde: 'Espera…',
  semConexaoLicoesKB: (v0: string | number, v1: string | number) =>
    `Sin conexión: lecciones ${formatValue(v0)} · ≈ ${formatValue(v1)} KB`,
  estudeSemConexao: 'Estudia sin conexión',
  baixarUnidade: (order: number) => `Descargar unidad ${formatValue(order)}`,
  apagarDownloads: 'Borrar descargas',
  novaVersaoDisponivel: 'Hay una nueva versión.',
  atualizarAgora: 'Actualizar ahora',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
