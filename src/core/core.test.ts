import { beforeAll, describe, expect, it } from 'vitest';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { fileURLToPath } from 'node:url';
import { codes, decode, encode, fano, frequencies, huffman, parseWeights } from './prefix';
import { encodeHamming, inspectHamming, type Variant } from './hamming';
import { gradeQuery } from './database';
import { tasks } from './sqlTasks';
import { defaults, restore, save, seeded } from './progress';

describe('префиксные коды',()=>{
  it('строит и обратимо кодирует пустой, односимвольный, русский и равновероятный текст',()=>{
    expect(frequencies('').length).toBe(0);
    for(const text of ['ЯЯЯЯ','Привет, мир!','АБВГДЕЖЗ','']){
      const entries=frequencies(text),h=huffman(entries).at(-1)?.forest[0],f=fano(entries).root;
      for(const root of [h,f]){const book=codes(root);expect(decode(encode(text,book),book)).toBe(text);expect(new Set(book.values()).size).toBe(book.size);}
    }
  });
  it('принимает корректные веса с десятичной запятой и отклоняет неверную сумму',()=>{
    expect(parseWeights('А : 0,7\nБ : 0.3',true)).toHaveLength(2);
    expect(()=>parseWeights('А : 0.7\nБ : 0.2',true)).toThrow();
  });
});

describe('код Хэмминга',()=>{
  it.each([['7','1011'],['15','10110101011'],['8','1011']] as [Variant,string][])('восстанавливает все одиночные ошибки для (%s)',(variant,data)=>{
    const word=encodeHamming(data,variant);
    for(let i=0;i<word.length;i++){const damaged=[...word];damaged[i]^=1;const answer=inspectHamming(damaged,variant);expect(answer.kind).toBe('corrected');expect(answer.corrected).toEqual(word);expect(answer.data).toBe(data);}
  });
  it('SECDED обнаруживает каждую пару ошибок и не исправляет её',()=>{
    const word=encodeHamming('1011','8');
    for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){const damaged=[...word];damaged[i]^=1;damaged[j]^=1;const answer=inspectHamming(damaged,'8');expect(answer.kind).toBe('double');expect(answer.data).toBeNull();}
  });
  it('показывает, что обычный Хэмминг ошибочно исправляет двойную ошибку',()=>{
    const word=encodeHamming('1011','7'),damaged=[...word];damaged[0]^=1;damaged[1]^=1;const answer=inspectHamming(damaged,'7');expect(answer.kind).toBe('corrected');expect(answer.corrected).not.toEqual(word);
  });
});

describe('SQL тренажёр и прогресс',()=>{
  let SQL:SqlJsStatic;
  beforeAll(async()=>{SQL=await initSqlJs({locateFile:()=>fileURLToPath(new URL('../../node_modules/sql.js/dist/sql-wasm.wasm',import.meta.url))});});
  it('проверяет все учебные задания по выполнению SQLite',()=>{
    expect(tasks).toHaveLength(32);
    for(const task of tasks){const result=gradeQuery(SQL,task.answer,task);expect(result.pass,`${task.id} ${task.topic}: ${result.message}`).toBe(true);}
  });
  it('сохраняет и безопасно восстанавливает прогресс',()=>{
    const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)};
    expect(restore(storage)).toEqual(defaults);save(storage,{solved:{a:'sql'},last:'sql',theme:'dark'});expect(restore(storage)).toEqual({solved:{a:'sql'},last:'sql',theme:'dark'});
    const first=seeded('seed'),second=seeded('seed');expect(Array.from({length:5},()=>first(100))).toEqual(Array.from({length:5},()=>second(100)));
  });
});
