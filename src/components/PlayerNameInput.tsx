import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';

interface Props {
  index: number;
  value: string;
  previousNames: readonly string[];
  takenNames: readonly string[];
  onChange: (value: string) => void;
}

export function PlayerNameInput({ index, value, previousNames, takenNames, onChange }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState(-1);
  const taken = new Set(takenNames.map(name => name.trim().toLowerCase()).filter(Boolean));
  const options = previousNames.filter(name => !taken.has(name.toLowerCase()) && name.toLowerCase().includes(filter.toLowerCase()));
  const expanded = open && options.length > 0;
  function select(name: string) {
    onChange(name);
    setOpen(false);
    setActive(-1);
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!options.length) return;
      event.preventDefault();
      setOpen(true);
      setActive(previous => event.key === 'ArrowDown' ? (previous + 1) % options.length : (previous <= 0 ? options.length - 1 : previous - 1));
    } else if (event.key === 'Enter' && expanded && active >= 0 && options[active]) {
      event.preventDefault();
      select(options[active]);
    }
  }
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-secondary">Player {index + 1}</label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={id + '-suggestions'}
        aria-activedescendant={expanded && active >= 0 ? id + '-option-' + active : undefined}
        type="text"
        maxLength={40}
        value={value}
        placeholder="Enter name"
        autoComplete="off"
        onFocus={() => { setFilter(''); setOpen(true); setActive(-1); }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        onChange={event => { onChange(event.target.value); setFilter(event.target.value); setOpen(true); setActive(-1); }}
        className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm placeholder:text-muted"
      />
      {expanded && (
        <ul role="listbox" aria-label="Saved player names" id={id + '-suggestions'} className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg">
          {options.map((name, i) => (
            <li key={name} role="option" id={id + '-option-' + i} aria-selected={i === active}>
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={event => event.preventDefault()}
                onClick={() => select(name)}
                onPointerEnter={() => setActive(i)}
                className={`w-full rounded-lg px-3 py-2.5 text-left text-sm ${i === active ? 'bg-selection' : 'hover:bg-paper'}`}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
