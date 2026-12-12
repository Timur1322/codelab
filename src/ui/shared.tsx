import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, CircleAlert } from 'lucide-react';
import type { Node, Entry } from '../core/prefix';
import { label, metrics } from '../core/prefix';
import type { Level } from '../core/sqlTasks';

export function Notice({children, ok}: {children:ReactNode; ok?:boolean}) {
  return <div className={'notice ' + (ok === true ? 'success' : ok === false ? 'error' : '')} role="status">
    {ok === true ? <CheckCircle2 size={17}/> : <CircleAlert size={17}/>}<div>{children}</div>
  </div>;
}

export function Theory({items}: {items:string[][]}) {
  return <section className="panel theory"><h2>Теория</h2>{items.map(([title,copy]) =>
    <details key={title}><summary>{title}<ChevronDown size={16}/></summary><p>{copy}</p></details>)}</section>;
}

export function LevelSelect({level, setLevel, disabled}: {level:Level; setLevel:(level:Level)=>void; disabled?:boolean}) {
  return <label>Сложность<select value={level} disabled={disabled} onChange={event => setLevel(Number(event.target.value) as Level)}>
    <option value={1}>Начальная</option><option value={2}>Средняя</option><option value={3}>Высокая</option>
  </select></label>;
}

export function useCountdown(deadline: number | null, onExpire: () => void) {
  const expiry = useRef(onExpire);
  expiry.current = onExpire;
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const now = Date.now();
      setClock(now);
      if (now >= deadline) expiry.current();
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [deadline]);
  return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - clock) / 1000));
}
export const formatTime = (seconds: number) => Math.floor(seconds/60) + ':' + String(seconds % 60).padStart(2,'0');
export const num = (n: number) => new Intl.NumberFormat('ru', {maximumFractionDigits: 3}).format(n);

type Point = {node:Node; x:number; y:number; parent?:Point; bit?:0|1};
export function Tree({forest, title = 'Дерево кодирования', highlight}: {forest:Node[]; title?:string; highlight?:string}) {
  const [selected, setSelected] = useState('');
  const points: Point[] = [];
  let column = 0;
  let maxY = 0;
  function place(node: Node, depth: number, parent?: Point, bit?:0|1) {
    maxY = Math.max(maxY, depth);
    const point:Point = {node, x:0, y:depth*66+30, parent, bit};
    points.push(point);
    const left = node.left ? place(node.left, depth+1, point, 0) : undefined;
    const right = node.right ? place(node.right, depth+1, point, 1) : undefined;
    point.x = left && right ? (left.x+right.x)/2 : column++*66+33;
    return point;
  }
  forest.forEach(node => place(node, 0));
  const size = Math.max(240,column*66);
  const offset = (size-column*66)/2;
  const active = points.find(point => point.node.id === selected);
  const path = new Set<Point>();
  for (let point = active; point; point = point.parent) path.add(point);
  return <div className="tree-area">
    {!points.length ? <p>Добавьте символы, чтобы построить дерево.</p> :
    <svg role="group" aria-label={title} viewBox={'0 0 '+size+' '+(maxY*66+65)} style={{width:Math.max(size,240)}}>
      {points.filter(point => point.parent).map(point => {
        const parent = point.parent!;
        return <g key={'edge'+point.node.id} className={path.has(point) ? 'active-edge' : ''}>
          <line x1={parent.x+offset} y1={parent.y} x2={point.x+offset} y2={point.y}/>
          <text x={(parent.x+point.x)/2+offset+8} y={(parent.y+point.y)/2} className="edge-label">{point.bit}</text>
        </g>;
      })}
      {points.map(({node,x,y}) => <g key={node.id} transform={'translate('+(x+offset)+' '+y+')'} className={'tree-node '+ (node.symbol !== undefined ? 'leaf ' : '') +
        ((node.id === selected || node.id === highlight) ? 'node-active' : '')} tabIndex={0} role="button"
        aria-label={(node.symbol === undefined ? 'Вершина' : 'Символ '+label(node.symbol))+', вес '+num(node.weight)}
        onClick={() => setSelected(node.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); setSelected(node.id);} }}>
        <circle r={22}/>
        <text y={node.symbol === undefined ? 4 : -2}>{node.symbol === undefined ? num(node.weight) : label(node.symbol)}</text>
        {node.symbol !== undefined && <text className="leaf-weight" y={12}>{num(node.weight)}</text>}
      </g>)}
    </svg>}
  </div>;
}

export function CodeTable({entries, book}: {entries:Entry[]; book:Map<string,string>}) {
  const total = entries.reduce((sum, item) => sum + item.weight, 0);
  return <div className="table-scroll"><table><thead><tr><th>Символ</th><th>Вес</th><th>Вероятность</th><th>Код</th></tr></thead>
    <tbody>{entries.map(({symbol,weight}) => <tr key={symbol}><td><kbd>{label(symbol)}</kbd></td><td>{num(weight)}</td><td>{num(100*weight/total)} %</td><td><code>{book.get(symbol) ?? '—'}</code></td></tr>)}</tbody>
  </table></div>;
}

export function Measures({data, expected = false}: {data:ReturnType<typeof metrics>; expected?:boolean}) {
  const items = [['Энтропия', num(data.entropy)+' бит/симв.'], ['Средняя длина', num(data.mean)+' бит/симв.'],
    [expected ? 'Ожидаемый объём' : 'Итоговый объём', num(data.bits)+' бит'], ['Эффективность', num(data.efficiency)+' %'],
    ['Экономия объёма', num(data.saving)+' %']];
  return <dl className="measures">{items.map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}
