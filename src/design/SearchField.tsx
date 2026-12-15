import { Search, X } from 'lucide-react';
import { useRef } from 'react';

export function SearchField({
  label,
  placeholder = label,
  value,
  onChange,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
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
