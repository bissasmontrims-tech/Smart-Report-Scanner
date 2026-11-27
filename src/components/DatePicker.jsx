import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { isoToDisplay, makeIso, parseIso, MONTHS } from '../utils/date.js';

const now = new Date();
const THIS_Y = now.getFullYear();
const TODAY = makeIso(THIS_Y, now.getMonth(), now.getDate());

export default function DatePicker({ value, onChange, placeholder = 'DD/MM/YY', clearable = false, disabled }) {
  const [open, setOpen] = useState(false);
  const start = value ? parseIso(value) : { y: THIS_Y, m: now.getMonth() };
  const [view, setView] = useState({ y: start.y, m: start.m });
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const toggle = () => {
    if (!open && value) setView({ y: parseIso(value).y, m: parseIso(value).m });
    setOpen(!open);
  };
  const shift = (d) => setView((v) => {
    const t = v.y * 12 + v.m + d;
    return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
  });

  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const years = Array.from({ length: 14 }, (_, i) => THIS_Y - 10 + i);

  return (
    <div className="relative" ref={ref}>
      <button type="button" disabled={disabled} onClick={toggle} className="input flex items-center justify-between text-left">
        <span className={value ? 'font-semibold' : 'text-slate-400'}>{value ? isoToDisplay(value) : placeholder}</span>
        <span className="flex items-center gap-1">
          {clearable && value && <X size={14} className="text-slate-400 hover:text-slate-700" onClick={(e) => { e.stopPropagation(); onChange(''); }} />}
          <CalendarDays size={16} className="text-slate-400" />
        </span>
      </button>
      {open && (
        <div className="card absolute left-0 z-40 mt-2 w-[280px] p-3 shadow-xl">
          <div className="mb-2 flex items-center gap-1">
            <button type="button" className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
            <select className="input !px-2 !py-1" value={view.m} onChange={(e) => setView({ ...view, m: Number(e.target.value) })}>
              {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
            <select className="input !w-24 !px-2 !py-1" value={view.y} onChange={(e) => setView({ ...view, y: Number(e.target.value) })}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <button type="button" className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => shift(1)}><ChevronRight size={16} /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />;
              const iso = makeIso(view.y, view.m, d);
              const sel = iso === value;
              return (
                <button key={iso} type="button" onClick={() => { onChange(iso); setOpen(false); }}
                  className={`rounded-lg py-1.5 text-sm transition ${sel ? 'bg-brand-800 font-semibold text-white' : iso === TODAY ? 'border border-brand-400 hover:bg-brand-50 dark:hover:bg-slate-800' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
