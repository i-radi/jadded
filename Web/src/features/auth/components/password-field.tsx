"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PasswordFieldProps extends ComponentProps<typeof Input> {
  id: string;
  label: string;
  error?: string;
}

export function PasswordField({ id, label, error, ...props }: PasswordFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="password" dir="ltr" aria-invalid={!!error} {...props} />
      {error ? <p className="text-start text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
