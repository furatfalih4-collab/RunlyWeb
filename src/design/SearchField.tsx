import { Search, X } from 'lucide-react';
import { useRef, useEffect } from 'react';

export function SearchField({
  label,
  focusKey,
  placeholder = label,
  value,
  onChange,
}: {
  label: string;
  focusKey?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusKey) field.current?.focus();
  }, [focusKey]);
  return (
    <div className="search-field">
      <Search aria-hidden="true" />
      <input
        ref={field}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        maxLength={200}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            onChange('');
          }
        }}
      />
      {value && (
        <button
          type="button"
          aria-label={'Clear ' + label.toLowerCase()}
          onClick={() => {
            onChange('');
            field.current?.focus();
          }}
        >
          <X />
        </button>
      )}
    </div>
  );
}
