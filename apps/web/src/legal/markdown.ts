// O pouco de Markdown que os textos legais usam: títulos, parágrafos, listas de um nível e negrito.
export type Block =
  { kind: 'h1' | 'h2' | 'h3' | 'p'; text: string } | { kind: 'ul'; items: string[] };

/** Troca os campos depois de separar os blocos: um valor não vira título nem lista. */
export function parse(source: string, values: Record<string, string>): Block[] {
  const fill = (text: string) =>
    text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const value = values[name];
      if (!value) throw new Error(`campo legal sem valor: ${name}`);
      return value;
    });
  const blocks: Block[] = [];
  for (const part of source
    .replaceAll('\r', '')
    .trim()
    .split(/\n{2,}/)) {
    const heading = /^(#{1,3}) (.+)$/.exec(part);
    if (heading) {
      blocks.push({ kind: `h${heading[1]!.length}` as 'h1', text: fill(heading[2]!) });
    } else if (part.startsWith('- ')) {
      const items = part
        .split(/\n- /)
        .map((item) => fill(item.replace(/^- /, '').replace(/\n\s*/g, ' ')));
      blocks.push({ kind: 'ul', items });
    } else blocks.push({ kind: 'p', text: fill(part.replaceAll('\n', ' ')) });
  }
  return blocks;
}

/** Pedaços de um texto: os de posição ímpar são negrito. */
export const bold = (text: string) => text.split('**');
