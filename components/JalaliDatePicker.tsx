'use client';

import {
  JALALI_MONTHS,
  formatJalaliDateString,
  getJalaliMonthDays,
  parseJalaliDate,
} from '@/lib/team-logic';

interface JalaliDatePickerProps {
  value: string;
  onChange: (value: string) => void;
  idPrefix?: string;
}

const YEARS = Array.from({ length: 76 }, (_, i) => 1405 - i); // 1405 down to 1330

export default function JalaliDatePicker({
  value,
  onChange,
  idPrefix = 'jalali',
}: JalaliDatePickerProps) {
  const parsed = parseJalaliDate(value);
  const year = parsed?.year ?? 1375;
  const month = parsed?.month ?? 1;
  const maxDays = getJalaliMonthDays(year, month);
  const day = parsed ? Math.min(parsed.day, maxDays) : 1;

  const handleUpdate = (nextYear: number, nextMonth: number, nextDay: number) => {
    const validMax = getJalaliMonthDays(nextYear, nextMonth);
    const clampedDay = Math.min(nextDay, validMax);
    onChange(formatJalaliDateString(nextYear, nextMonth, clampedDay));
  };

  return (
    <div className="grid grid-cols-3 gap-2">
      <div>
        <label
          htmlFor={`${idPrefix}-year`}
          className="block text-[11px] text-slate-400 mb-1"
        >
          Year (Shamsi)
        </label>
        <select
          id={`${idPrefix}-year`}
          value={parsed ? year : ''}
          onChange={(e) => {
            if (!e.target.value) {
              onChange('');
              return;
            }
            handleUpdate(Number(e.target.value), month, day);
          }}
          className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-2.5 text-sm text-slate-100 tabular-nums focus:border-sky-400 focus:outline-none"
        >
          <option value="">Year</option>
          {YEARS.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-month`}
          className="block text-[11px] text-slate-400 mb-1"
        >
          Month
        </label>
        <select
          id={`${idPrefix}-month`}
          value={parsed ? month : ''}
          onChange={(e) => {
            if (!e.target.value) {
              onChange('');
              return;
            }
            handleUpdate(year, Number(e.target.value), day);
          }}
          className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-2.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
        >
          <option value="">Month</option>
          {JALALI_MONTHS.map((label, idx) => (
            <option key={label} value={idx + 1}>
              {String(idx + 1).padStart(2, '0')} - {label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-day`}
          className="block text-[11px] text-slate-400 mb-1"
        >
          Day
        </label>
        <select
          id={`${idPrefix}-day`}
          value={parsed ? day : ''}
          onChange={(e) => {
            if (!e.target.value) {
              onChange('');
              return;
            }
            handleUpdate(year, month, Number(e.target.value));
          }}
          className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-2.5 text-sm text-slate-100 tabular-nums focus:border-sky-400 focus:outline-none"
        >
          <option value="">Day</option>
          {Array.from({ length: maxDays }, (_, idx) => idx + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
