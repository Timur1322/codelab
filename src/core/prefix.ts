export type Entry = { symbol: string; weight: number };
export type Node = { id: string; weight: number; symbol?: string; left?: Node; right?: Node };
export type Frame = { forest: Node[]; message: string };

export const label = (symbol: string) => ({ ' ': '␣', '\n': '↵', '\t': '⇥' }[symbol] ?? symbol);
const sortNodes = (nodes: Node[]) => [...nodes].sort((a, b) => a.weight - b.weight || a.id.localeCompare(b.id));
const tolerance = (scale: number) => scale * 1e-10;

export function frequencies(text: string): Entry[] {
  const count = new Map<string, number>();
  for (const symbol of text) count.set(symbol, (count.get(symbol) ?? 0) + 1);
  return [...count].map(([symbol, weight]) => ({ symbol, weight }));
}

export function parseWeights(text: string, probabilities: boolean): Entry[] {
  const seen = new Set<string>();
  const entries = text.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const [key, value, ...rest] = line.split(' : ');
    const symbol = key === '␣' ? ' ' : key === '↵' ? '\n' : key === '⇥' ? '\t' : key?.trim();
    const weight = Number(value?.trim().replace(',', '.'));
    if (!symbol || [...symbol].length !== 1 || seen.has(symbol) || rest.length ||
        !/^\d+(?:[.,]\d+)?$/.test(value?.trim() ?? '') || !Number.isFinite(weight) ||
        weight <= 0 || (probabilities ? weight > 1 : !Number.isSafeInteger(weight))) {
      throw new Error('В каждой строке задайте уникальный символ и положительный вес. Пример записи — А : 5.');
    }
    seen.add(symbol);
    return { symbol, weight };
  });
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  if (!Number.isFinite(total) || (!probabilities && !Number.isSafeInteger(total))) throw new Error('Сумма весов слишком велика.');
  if (probabilities && entries.length && Math.abs(total - 1) > 1e-8) throw new Error('Сумма вероятностей должна равняться 1.');
  return entries;
}

export const leaves = (entries: Entry[]): Node[] => entries.map(({symbol, weight}, i) => ({id: 's' + i, symbol, weight}));
export const cheapest = (nodes: Node[]) => sortNodes(nodes).slice(0, 2);

export function merge(nodes: Node[], ids: string[]): Node[] {
  const ordered = cheapest(nodes);
  const picked = ids.map(id => nodes.find(node => node.id === id));
  if (picked.length !== 2 || ids[0] === ids[1] || !picked[0] || !picked[1] || ordered.length !== 2) {
    throw new Error('Выберите две разные вершины.');
  }
  const weights = picked.map(node => node!.weight).sort((a, b) => a - b);
  if (weights.some((weight, i) => Math.abs(weight - ordered[i].weight) > tolerance(ordered[i].weight))) {
    throw new Error('Нужны две вершины с наименьшими весами. При равных весах подойдёт любая из них.');
  }
  const [left, right] = picked;
  return sortNodes([...nodes.filter(node => !ids.includes(node.id)), {
    id: 'm' + nodes.length, weight: left.weight + right.weight, left, right
  }]);
}

export function huffman(entries: Entry[]): Frame[] {
  let forest = sortNodes(leaves(entries));
  const frames = [{forest, message: 'Созданы листья. Вес каждого листа равен частоте символа.'}];
  while (forest.length > 1) {
    const [first, second] = cheapest(forest);
    forest = merge(forest, [first.id, second.id]);
    frames.push({forest, message: 'Объединены веса ' + first.weight + ' и ' + second.weight + '.'});
  }
  return frames;
}

export function splitOptions(items: Node[]) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let prefix = 0;
  const gaps = items.slice(0, -1).map(item => {
    prefix += item.weight;
    return Math.abs(total - 2 * prefix);
  });
  const best = Math.min(...gaps);
  return gaps.flatMap((gap, i) => Math.abs(gap - best) <= tolerance(total) ? [i + 1] : []);
}

export function fano(entries: Entry[], choices: number[] = []) {
  const items = leaves(entries).sort((a, b) => b.weight - a.weight);
  const frames: Frame[] = [];
  let decision = 0;
  let pending: Node[] = [];
  const sum = (nodes: Node[]) => nodes.reduce((total, node) => total + node.weight, 0);
  const root = items.length > 1 ? {id:'g',weight:sum(items)} : items[0];
  const snapshot = (node: Node): Node => ({...node,...(node.left?{left:snapshot(node.left)}:{}),...(node.right?{right:snapshot(node.right)}:{})});
  const group = (nodes: Node[], id: string, parent: Node): void => {
    const valid = splitOptions(nodes);
    const selected = valid.includes(choices[decision]);
    if (!selected && !pending.length) pending = nodes;
    const cut = selected ? choices[decision] : valid[0];
    decision++;
    if (!valid.includes(cut)) throw new Error('Есть граница, при которой суммарные веса групп ближе друг к другу.');
    const left=nodes.slice(0,cut),right=nodes.slice(cut);
    parent.left=left.length===1?left[0]:{id:id+'0',weight:sum(left)};
    parent.right=right.length===1?right[0]:{id:id+'1',weight:sum(right)};
    frames.push({forest:root?[snapshot(root)]:[],message:'Разделение группы после символа «'+label(nodes[cut-1].symbol!)+'». Суммы групп: '+sum(left)+' и '+sum(right)+'.'});
    if(left.length>1)group(left,id+'0',parent.left);
    if(right.length>1)group(right,id+'1',parent.right);
  };
  frames.unshift({forest: items, message: 'Символы отсортированы от большего веса к меньшему.'});
  if(root&&items.length>1)group(items,'g',root);
  if(root)frames.push({forest:[root],message:'Дерево построено. Путь от корня определяет код символа.'});
  return {frames,root,pending};
}

export function codes(root?: Node): Map<string, string> {
  const result = new Map<string, string>();
  function visit(node: Node, prefix: string) {
    if (node.symbol !== undefined) result.set(node.symbol, prefix || '0');
    if (node.left) visit(node.left, prefix + '0');
    if (node.right) visit(node.right, prefix + '1');
  }
  if (root) visit(root, '');
  return result;
}

export function encode(text: string, book: Map<string, string>) {
  return [...text].map(symbol => {
    const word = book.get(symbol);
    if (word === undefined) throw new Error('Символ «' + label(symbol) + '» отсутствует в таблице.');
    return word;
  }).join('');
}

export function decode(bits: string, book: Map<string, string>) {
  const words = new Map([...book].map(([symbol, word]) => [word, symbol]));
  const prefixes = new Set([...words.keys()].flatMap(word => [...word].map((_, i) => word.slice(0, i + 1))));
  let prefix = '';
  const result: string[] = [];
  for (const bit of bits) {
    prefix += bit;
    if (!prefixes.has(prefix)) throw new Error('Встречена последовательность, отсутствующая в дереве.');
    if (words.has(prefix)) {
      result.push(words.get(prefix)!);
      prefix = '';
    }
  }
  if (prefix) throw new Error('Последнее кодовое слово осталось незавершённым.');
  return result.join('');
}

export function metrics(entries: Entry[], book: Map<string, string>, originalBits: number) {
  const weight = entries.reduce((sum, item) => sum + item.weight, 0);
  const bits = entries.reduce((sum, entry) => sum + entry.weight * (book.get(entry.symbol)?.length ?? 0), 0);
  const entropy = weight ? -entries.reduce((sum, entry) => {
    const p = entry.weight / weight;
    return sum + p * Math.log2(p);
  }, 0) : 0;
  const mean = weight ? bits / weight : 0;
  return { entropy, mean, bits, efficiency: mean ? entropy / mean * 100 : 0,
    saving: originalBits ? (1 - bits / originalBits) * 100 : 0 };
}
