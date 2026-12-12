import { logoutAction } from "@/app/auth-actions";
import Image from "next/image";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ButtonVariant } from "@/components/ui/button";

type LogoutButtonProps = {
  className?: string;
  variant?: ButtonVariant;
  icon?: boolean;
};

export function LogoutButton({ className, variant = "secondary", icon }: LogoutButtonProps) {
  return (
    <form action={logoutAction}>
      <SubmitButton variant={variant} className={className} loadingLabel="Keluar…">
        {icon ? <Image src="/icons/logout.svg" width={18} height={18} alt="" /> : null}
        Keluar
      </SubmitButton>
    </form>
  );
}
