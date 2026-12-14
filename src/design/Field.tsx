import { Children, isValidElement, useState, type ReactNode, type ComponentProps } from 'react';
import { Choice } from './Choice';
export function Field({
  label,
  value,
  onChange,
  defaultValue,
  name,
  required,
  children,
}: {
  label: string;
  value?: string;
  onChange?: (next: string) => void;
  defaultValue?: string;
  name?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const options: [string, string, string?, boolean?][] = [];
  Children.forEach(children, (item) => {
    if (!isValidElement<ComponentProps<'option'>>(item)) return;
    const title = Children.toArray(item.props.children).join('');
    options.push([String(item.props.value ?? title), title, undefined, item.props.disabled]);
  });
  const [local, set] = useState(defaultValue),
    selected = value ?? local ?? options[0]?.[0] ?? '';
  return (
    <span className="field-choice">
      <Choice
        className="field-trigger"
        label={label}
        options={options}
        value={selected}
        change={(v) => {
          set(v);
          onChange?.(v);
        }}
      />
      {name && (
        <input
          name={name}
          value={selected}
          required={required}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={() => {}}
          onInvalid={(e) => {
            e.preventDefault();
            e.currentTarget.parentElement?.querySelector('button')?.click();
          }}
        />
      )}
    </span>
  );
}
