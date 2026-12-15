import { Icon } from "@/components/public/icon";

type AuthInputProps = {
  label: string;
  name: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  hint?: string;
};

function iconFor(name: string, type: string): "mail" | "lock" | "user" | "pin" {
  if (type === "password") return "lock";
  if (type === "email" || name.includes("email")) return "mail";
  if (name.includes("city")) return "pin";
  return "user";
}

export function AuthInput({
  label,
  name,
  type = "text",
  autoComplete,
  required,
  minLength,
  placeholder,
  hint,
}: AuthInputProps) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={name} className="font-heading text-xs font-bold text-slate-700">
        {label}
        {required ? <span className="text-brand" aria-hidden="true"> *</span> : null}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">
          <Icon name={iconFor(name, type)} size={17} />
        </span>
        <input
          id={name}
          name={name}
          type={type}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          placeholder={placeholder}
          aria-describedby={hint ? `${name}-hint` : undefined}
          className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-11 pr-4 text-sm text-inkdark placeholder:text-slate-400 transition-all duration-200 hover:border-slate-300 focus:border-brand focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand/10"
        />
      </div>
      {hint ? (
        <p id={`${name}-hint`} className="text-[11px] leading-relaxed text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
