import type { InputHTMLAttributes, SelectHTMLAttributes, ReactNode } from "react";

type FieldProps = { id: string; label: string; hint?: string; error?: string; required?: boolean; children: ReactNode };
function description(id: string, hint?: string, error?: string) {
  return [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
}
export function FormField({ id, label, hint, error, required, children }: FieldProps) {
  return <div className="ui-field"><label className="ui-field-label" htmlFor={id}>{label}{required ? <span aria-hidden="true"> *</span> : null}</label>{children}
    {hint ? <p className="ui-field-hint" id={`${id}-hint`}>{hint}</p> : null}{error ? <p className="ui-field-error" id={`${id}-error`}>{error}</p> : null}
  </div>;
}
export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} className={`ui-control ${className}`} />; }
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...props} className={`ui-control ${className}`} />; }
type SharedFieldProps = Omit<FieldProps, "children">;
export function TextField({ id, label, hint, error, ...props }: SharedFieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  return <FormField id={id} label={label} hint={hint} error={error} required={props.required}>
    <Input {...props} id={id} aria-invalid={!!error || undefined} aria-describedby={[description(id, hint, error), props["aria-describedby"]].filter(Boolean).join(" ") || undefined} />
  </FormField>;
}
export function SelectField({ id, label, hint, error, ...props }: SharedFieldProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">) {
  return <FormField id={id} label={label} hint={hint} error={error} required={props.required}>
    <Select {...props} id={id} aria-invalid={!!error || undefined} aria-describedby={[description(id, hint, error), props["aria-describedby"]].filter(Boolean).join(" ") || undefined} />
  </FormField>;
}
