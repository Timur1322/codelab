import { useMemo, useState } from 'react';
import { checks, controlPositions, encodeHamming, inspectHamming, isCheck, type Variant } from '../core/hamming';
import { Notice } from './shared';

export function HammingLab({onSolved}:{onSolved:()=>void}) {
  const [variant,setVariant]=useState<Variant>('7');
  const [data,setData]=useState('1011');
  const [sent,setSent]=useState<number[]>([]);
  const [positions,setPositions]=useState<number[]>([]);
  const [result,setResult]=useState('');
  const [selected,setSelected]=useState<number|null>(null);
  const length=Number(variant), encoded=useMemo(()=>encodeHamming(data,variant),[data,variant]);
  const received=sent.length===length?sent:encoded;
  const check=sent.length===length?inspectHamming(received,variant):null;
  function choose(v:Variant){setVariant(v);setData(v==='15'?'10110101011':'1011');setSent([]);setPositions([]);setResult('');setSelected(null);}
  function transmit(){setSent([...encoded]);setPositions([]);setResult('Передайте слово, затем нажмите биты, чтобы добавить помеху.');}
  function flip(index:number){const next=[...received];next[index]^=1;setSent(next);setResult('Бит '+(index+1)+' инвертирован каналом связи.');}
  function decode(){if(sent.length!==length){setResult('Сначала передайте кодовое слово.');return;}const decoded=inspectHamming(sent,variant);setResult(decoded.kind==='double'?'Обнаружены две ошибки. SECDED отказывается исправлять слово.':'Синдром '+decoded.syndrome+(decoded.position?' — исправлена позиция '+decoded.position:'.')+' Данные: '+decoded.data);if(decoded.kind==='clean'||decoded.kind==='corrected')onSolved();}
  return <div className="stack">
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">КАНАЛ СВЯЗИ</span><h2>Соберите и проверьте кодовое слово</h2></div><label>Вариант<select value={variant} onChange={e=>choose(e.target.value as Variant)}><option value="7">Хэмминг (7,4)</option><option value="15">Хэмминг (15,11)</option><option value="8">SECDED (8,4)</option></select></label></div>
      <label>Информационные биты<input className="bit-input" inputMode="numeric" value={data} maxLength={variant==='15'?11:4} onChange={e=>{setData(e.target.value.replace(/[^01]/g,'').slice(0,variant==='15'?11:4));setSent([]);setResult('');}}/><small>Введите {variant==='15'?11:4} цифр 0 или 1. Контрольные биты стоят на позициях 1, 2, 4{variant==='15'?' и 8':''}.</small></label>
      <h3>Передатчик</h3><div className="bit-row">{encoded.map((bit,i)=><button key={i} className={'bit '+(isCheck(i+1)?'control':'data-bit')+(selected!==null&&checks(selected,variant).includes(i+1)?' highlighted':'')} onClick={()=>setSelected(isCheck(i+1)?i+1:null)} aria-label={'Позиция '+(i+1)+', '+(isCheck(i+1)?'контрольный':'информационный')+' бит '+bit}><small>{i+1}</small>{bit}</button>)}</div>
      <div className="toolbar"><button className="btn primary" onClick={transmit}>Передать</button><button className="btn quiet" onClick={()=>{transmit();const a=encoded.map((_,i)=>i);const i=a[Math.floor(Math.random()*a.length)]!;const w=[...encoded];w[i]^=1;setSent(w);setResult('Канал случайно изменил позицию '+(i+1)+'.');}}>Случайная одиночная ошибка</button><button className="btn quiet" onClick={()=>{transmit();const a=encoded.map((_,i)=>i).sort(()=>Math.random()-.5);const w=[...encoded];for(const i of a.slice(0,2))w[i]^=1;setSent(w);setResult('Канал внёс две ошибки. Сравните обычный Хэмминг и SECDED.');}}>Две ошибки</button></div>
    </section>
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">ПРИЁМНИК</span><h2>Повреждённое слово</h2></div><button className="btn primary" onClick={decode}>Вычислить синдром и декодировать</button></div>
      <div className="bit-row">{received.map((bit,i)=><button key={i} className={'bit '+(isCheck(i+1)?'control':'data-bit')+(positions.includes(i+1)?' highlighted':'')} onClick={()=>flip(i)} aria-label={'Инвертировать бит '+(i+1)} title="Нажмите, чтобы инвертировать бит"><small>{i+1}</small>{bit}</button>)}</div>
      <div className="toolbar"><span className="muted">Выделите контрольную позицию передатчика, чтобы увидеть проверяемые биты.</span>{controlPositions(variant).map(p=><button key={p} className="btn quiet" onClick={()=>setSelected(p)}>Проверка {p}: {checks(p,variant).map(i=>received[i-1]).reduce((a,b)=>a^b,0)}</button>)}</div>
      {result&&<Notice ok={result.includes('Данные:')||result.startsWith('Синдром 0')}>{result}</Notice>}
      {check&&<p className="muted">Текущее состояние: синдром {check.syndrome}{check.global!==undefined?' · общая чётность '+check.global:''}. Биты 1…{length} нумеруются слева направо.</p>}
      <p className="callout">Обычный код Хэмминга исправляет одиночную ошибку, но при двух ошибках синдром может указать на третью позицию. SECDED обнаруживает двойную ошибку и не исправляет её автоматически.</p>
    </section>
  </div>;
}
