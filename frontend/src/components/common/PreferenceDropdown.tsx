import { useId, useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';

interface Option<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
  lang?: string;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  compact?: boolean;
}

export default function PreferenceDropdown<T extends string>({ label, value, options, onChange, compact }: Props<T>) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = options.find((option) => option.value === value) ?? options[0];

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className={compact ? 'preference-dropdown is-compact' : 'preference-dropdown'}
         onBlur={(event) => {
           if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
         }}
         onKeyDown={(event) => {
           if (event.key === 'Escape' && open) {
             event.preventDefault();
             close();
           }
         }}>
      <button className="preference-trigger" ref={trigger} type="button"
              aria-label={`${label}, ${selected.label}`} aria-expanded={open} aria-controls={id}
              onClick={() => {
                trigger.current?.focus();
                setOpen(!open);
              }}>
        {selected.icon}
        <span className="preference-value" lang={selected.lang}>{selected.label}</span>
        <span className="preference-chevron"><Icon name="chevron" /></span>
      </button>
      <div className="preference-options" id={id} role="group" aria-label={label} aria-hidden={!open}>
        {options.map((option) => (
          <button type="button" key={option.value} lang={option.lang} aria-pressed={value === option.value}
                  tabIndex={open ? 0 : -1} onClick={() => { onChange(option.value); close(); }}>
            {option.icon}
            <span>{option.label}</span>
            {value === option.value && <Icon name="check" />}
          </button>
        ))}
      </div>
    </div>
  );
}
