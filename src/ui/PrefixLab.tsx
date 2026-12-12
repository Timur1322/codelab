import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, GitCompareArrows, Pause, Play, RotateCcw } from 'lucide-react';
import { cheapest, codes, decode, encode, fano, frequencies, huffman, label, leaves, merge, metrics, parseWeights, splitOptions, type Entry, type Node } from '../core/prefix';
import { CodeTable, Measures, Notice, Tree, num } from './shared';

const example = 'ИНФОРМАТИКА';
const defaults = {huffman:'А : 10\nБ : 8\nВ : 7\nГ : 6\nД : 5', fano:'А : 0.3\nБ : 0.25\nВ : 0.2\nГ : 0.15\nД : 0.1'};

function read(text: string, weights: boolean, probability: boolean) {
  try {
    if (!weights && text.length > 20000) throw new Error('В лаборатории доступно до 20 000 знаков текста.');
    const entries = weights ? parseWeights(text, probability) : frequencies(text);
    if (entries.length > 64) throw new Error('Используйте до 64 разных символов для читаемого дерева.');
    return {entries, error:''};
  } catch (error) {return {entries:[], error:(error as Error).message};}
}
const bytes = (text: string) => new TextEncoder().encode(text).length * 8;

export function PrefixLab({algorithm}: {algorithm:'huffman'|'fano'}) {
  const shannon = algorithm === 'fano';
  const [text,setText] = useState(example);
  const [weightText,setWeightText] = useState(defaults[algorithm]);
  const [weights,setWeights] = useState(false);
  const [step,setStep] = useState(0);
  const [speed,setSpeed] = useState(780);
  const [playing,setPlaying] = useState(false);
  const [manual,setManual] = useState(false);
  const [forest,setForest] = useState<Node[]|null>(null);
  const [picked,setPicked] = useState<string[]>([]);
  const [cuts,setCuts] = useState<number[]>([]);
  const [feedback,setFeedback] = useState({text:'',ok:false});
  const [sample,setSample] = useState<string|null>(null);
  const [bits,setBits] = useState<string|null>(null);
  const parsed = useMemo(() => read(weights ? weightText : text, weights, shannon), [weights, weightText,text,shannon]);
  const {entries, error} = parsed;
  const built = useMemo(() => shannon ? fano(entries, cuts) : {frames:huffman(entries),root:undefined,pending:[]}, [shannon,entries,cuts]);
  const {frames,pending} = built;
  const last = frames.length-1;
  const frame = frames[Math.min(step,last)];
  const currentForest = forest ?? leaves(entries);
  const manualDone = shannon ? !pending.length : currentForest.length <= 1;
  const root = shannon ? built.root : manual ? currentForest[0] : frames[last].forest[0];
  const book = codes(root);
  const complete = entries.length > 0 && (manual ? manualDone : step === last);
  const baseline = weights ? entries.reduce((sum, entry) => sum + bytes(entry.symbol)*entry.weight,0) : bytes(text);
  const data = metrics(entries, book, baseline);
  const message = sample ?? (weights ? entries.map(item => item.symbol).join('') : text);
  let stream = '', restored = '', encodingError = '', decodingError = '';
  if (complete) {
    try { stream = encode(message,book); } catch (error) { encodingError = (error as Error).message; }
    try { restored = decode((bits ?? stream).replace(/\s/g,''),book); } catch (error) { decodingError = (error as Error).message; }
  }

  useEffect(() => {
    if (!playing) return;
    if (step === last) {setPlaying(false);return;}
    const timer = window.setTimeout(() => setStep(step+1), speed);
    return () => window.clearTimeout(timer);
  },[playing,step,last,speed]);

  function reset() {
    setStep(0);setPlaying(false);setForest(null);setPicked([]);setCuts([]);setFeedback({text:'',ok:false});setBits(null);setSample(null);
  }
  function submit(cut?:number) {
    try {
      if (shannon && cut !== undefined) {
        if (!splitOptions(pending).includes(cut)) throw new Error('Попробуйте соседнюю границу. Сравните разность сумм двух групп.');
        setCuts([...cuts,cut]);
      } else {
        setForest(merge(currentForest,picked));setPicked([]);
      }
      setFeedback({text:shannon ? 'Группы имеют минимальную разность весов.' : 'Объединены две вершины с наименьшими весами.',ok:true});
    } catch (error) {setFeedback({text:(error as Error).message,ok:false});}
  }

  return <>
    <div className="lab-grid">
      <section className="panel input-panel">
        <h2>Исходные данные</h2>
        <div className="segmented" aria-label="Вид исходных данных">
          <button aria-pressed={!weights} onClick={() => {setWeights(false);reset();}}>Текст</button>
          <button aria-pressed={weights} onClick={() => {setWeights(true);reset();}}>{shannon ? 'Вероятности' : 'Частоты'}</button>
        </div>
        {weights ? <label>Символ и {shannon ? 'вероятность' : 'частота'} в каждой строке
          <textarea rows={7} value={weightText} onChange={event => {setWeightText(event.target.value);reset();}} spellCheck={false}/>
          <small>Формат «А : {shannon ? '0,5' : '5'}». Для пробела используйте ␣.</small>
        </label> : <label>Текст сообщения<textarea rows={5} value={text} onChange={event => {setText(event.target.value);reset();}} spellCheck={false}/></label>}
        {error && <Notice ok={false}>{error}</Notice>}
        <div className="section-rule"/><h3>Таблица символов</h3>
        <CodeTable entries={entries} book={complete ? book : new Map()}/>
      </section>
      <section className="panel visual-panel">
        <div className="panel-heading"><h2>Построение дерева</h2>
          <button className="btn quiet" aria-pressed={manual} onClick={() => {setManual(!manual);reset();}}>{manual ? 'Демонстрация' : 'Самостоятельно'}</button>
        </div>
        {manual ? <>
          <p>{manualDone ? 'Построение завершено.' : shannon ? 'Укажите границу между двумя непрерывными группами.' : 'Выберите две вершины с минимальным весом.'}</p>
          {!manualDone && (shannon ? <div className="choice-row">{pending.map((node,i) => <span className="split-item" key={node.id}><kbd>{label(node.symbol!)} · {num(node.weight)}</kbd>
            {i < pending.length-1 && <button className="btn quiet" onClick={() => submit(i+1)} aria-label={'Разделить после '+label(node.symbol!)}>|</button>}</span>)}</div> :
          <div className="choice-row">{currentForest.map(node => <button className="btn quiet" key={node.id} aria-pressed={picked.includes(node.id)}
            onClick={() => setPicked(picked.includes(node.id) ? picked.filter(id => id !== node.id) : [...picked.slice(-1),node.id])}>
            {node.symbol !== undefined ? label(node.symbol) : 'Вершина '+node.id.slice(1)} · {num(node.weight)}</button>)}
            <button className="btn primary" onClick={() => submit()} disabled={picked.length !== 2}>Объединить</button></div>)}
          {feedback.text && <Notice ok={feedback.ok}>{feedback.text}</Notice>}
        </> : <>
          <div className="step-line"><span>Шаг {step+1} из {frames.length}</span><progress max={Math.max(last,1)} value={last ? step : Number(Boolean(entries.length))}/></div>
          <p className="step-copy" aria-live="polite">{frame.message}</p>
        </>}
        <Tree forest={manual ? shannon ? manualDone && root ? [root] : pending : currentForest : frame.forest}/>
        {!manual && <div className="controls">
          <button className="btn icon" title="В начало" aria-label="В начало" onClick={() => {setStep(0);setPlaying(false);}}><RotateCcw size={17}/></button>
          <button className="btn icon" title="Назад" aria-label="Предыдущий шаг" disabled={step === 0} onClick={() => {setStep(step-1);setPlaying(false);}}><ArrowLeft size={17}/></button>
          <button className="btn primary" disabled={!last} onClick={() => {if (step === last) setStep(0);setPlaying(!playing);}}>{playing ? <Pause size={16}/> : <Play size={16}/>} {playing ? 'Пауза' : 'Проиграть'}</button>
          <button className="btn icon" title="Далее" aria-label="Следующий шаг" disabled={step === last} onClick={() => {setStep(step+1);setPlaying(false);}}><ArrowRight size={17}/></button>
          <label className="speed">Скорость<select value={speed} onChange={event => setSpeed(Number(event.target.value))}><option value={1250}>0,6×</option><option value={780}>1×</option><option value={350}>2×</option></select></label>
        </div>}
      </section>
    </div>
    {complete && <section className="panel">
      <h2>Кодирование и восстановление</h2><Measures data={data} expected={weights && shannon}/>
      <p className="muted">{weights && shannon ? 'Размеры приведены в расчёте на один символ. ' : ''}Исходное представление — UTF‑8 ({num(baseline)} бит). Полезная нагрузка считается без хранения дерева, таблицы кодов, заголовка и выравнивания до байта.</p>
      <div className="codec-grid">
        <label>Сообщение<textarea rows={3} value={message} onChange={event => {setSample(event.target.value);setBits(null);}}/></label>
        <label>Поток битов<textarea className="mono" rows={3} value={bits ?? stream} onChange={event => setBits(event.target.value)}/></label>
        <label>Декодированный текст<textarea rows={3} readOnly value={restored}/></label>
      </div>
      {(encodingError || decodingError) && <Notice ok={false}>{[encodingError,decodingError].filter(Boolean).join(' ')}</Notice>}
    </section>}
  </>;
}

export function CompareLab() {
  const [text,setText] = useState('ААААААААААББББББББВВВВВВВГГГГГГДДДДД');
  const [table,setTable] = useState(defaults.huffman);
  const [weights,setWeights] = useState(false);
  const {entries,error} = read(weights ? table : text, weights, false);
  const baseline = weights ? entries.reduce((sum,item) => sum+item.weight*bytes(item.symbol),0) : bytes(text);
  const methods = [
    {name:'Хаффман',root:huffman(entries).at(-1)?.forest[0],color:'mint'},
    {name:'Шеннон — Фано',root:fano(entries).root,color:'purple'}
  ].map(item => ({...item,book:codes(item.root),data:metrics(entries,codes(item.root),baseline)}));
  const maximum = Math.max(...methods.map(method => method.data.bits),1);
  return <>
    <section className="panel">
      <div className="panel-heading"><h2>Общий источник</h2><div className="segmented"><button aria-pressed={!weights} onClick={() => setWeights(false)}>Текст</button><button aria-pressed={weights} onClick={() => setWeights(true)}>Частоты</button></div></div>
      <div className="choice-row">
        <button className="btn quiet" onClick={() => {setWeights(true);setTable('А : 4\nБ : 4\nВ : 4\nГ : 4');}}>Равная длина</button>
        <button className="btn quiet" onClick={() => {setWeights(true);setTable('А : 35\nБ : 17\nВ : 17\nГ : 16\nД : 15');}}>Контрпример: 230 и 231 бит</button>
      </div>
      <label>{weights ? 'Символ : частота' : 'Сообщение'}<textarea rows={weights ? 5 : 2} value={weights ? table : text} onChange={event => (weights ? setTable : setText)(event.target.value)}/></label>
      {error && <Notice ok={false}>{error}</Notice>}
    </section>
    {!!entries.length && <>
      <section className="panel"><div className="panel-heading"><h2>Итоговая длина сообщения</h2><GitCompareArrows size={20}/></div>
        {methods.map(method => <div key={method.name} className={'bar-row '+method.color}><span>{method.name}</span><div className="bar-track"><div style={{width:100*method.data.bits/maximum+'%'}}/></div><b>{num(method.data.bits)} бит</b></div>)}
        <p className="muted">Исходный размер UTF‑8 — {num(baseline)} бит. Тест сравнивает полезную нагрузку без дерева, таблицы, заголовка и дополнения до байта.</p>
        <p>Хаффман объединяет два самых лёгких поддерева на каждом шаге. В оптимальном дереве они могут находиться рядом на максимальной глубине. Шеннон — Фано выбирает раннее разделение по близости сумм, поэтому локально лучший разрез может дать неоптимальную итоговую длину.</p>
      </section>
      <div className="equal-grid">{methods.map(method => <section key={method.name} className={'panel '+method.color}><h2>{method.name}</h2><Measures data={method.data}/>
        <Tree title={'Дерево: '+method.name} forest={method.root ? [method.root] : []}/><CodeTable entries={entries} book={method.book}/></section>)}</div>
    </>}
  </>;
}
export { cheapest };
