export type Variant = '7' | '15' | '8';
export const width = (variant: Variant) => variant === '15' ? 11 : 4;
export const isCheck = (position: number) => (position & (position - 1)) === 0;
export const XOR = (bits: number[]) => bits.reduce((a, b) => a ^ b, 0);

export function layout(data: string, variant: Variant) {
  if (!new RegExp('^[01]{' + width(variant) + '}$').test(data)) {
    throw new Error('Введите ровно ' + width(variant) + ' двоичных цифр.');
  }
  let index = 0;
  return Array.from({length: Number(variant)}, (_, i) => isCheck(i + 1) ? 0 : Number(data[index++]));
}

export function checks(position: number, variant: Variant) {
  return Array.from({length: Number(variant)}, (_, i) => i + 1)
    .filter(p => variant === '8' && position === 8 || p !== 8 && (p & position) !== 0 || variant === '15' && (p & position) !== 0);
}
export const controlPositions = (variant: Variant) => Array.from({length: Number(variant)}, (_, i) => i + 1).filter(isCheck);

export function encodeHamming(data: string, variant: Variant) {
  const word = layout(data, variant);
  for (const position of controlPositions(variant)) {
    word[position - 1] = XOR(checks(position, variant).map(p => word[p - 1]));
  }
  return word;
}

export function inspectHamming(received: number[], variant: Variant) {
  if (received.length !== Number(variant) || received.some(bit => bit !== 0 && bit !== 1)) {
    throw new Error('Неверная длина или состав кодового слова.');
  }
  const extended = variant === '8';
  const syndrome = controlPositions(variant).filter(p => !extended || p !== 8)
    .reduce((sum, p) => sum + p * XOR(checks(p, variant).map(i => received[i - 1])), 0);
  const global = extended ? XOR(received) : undefined;
  const kind = extended && syndrome && global === 0 ? 'double' : syndrome || global ? 'corrected' : 'clean';
  const position = kind === 'corrected' ? syndrome || 8 : null;
  const corrected = [...received];
  if (position) corrected[position - 1] ^= 1;
  return {syndrome, global, kind, position, corrected,
    data: kind === 'double' ? null : corrected.filter((_, i) => !isCheck(i + 1)).join('')};
}
