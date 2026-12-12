import { TextField } from "@/components/ui/form-field";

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
      <TextField
        label={label}
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        placeholder={placeholder}
        hint={hint}
      />
  );
}
