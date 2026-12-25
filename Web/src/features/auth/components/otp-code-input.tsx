"use client";

import type { ChangeEvent, ComponentProps } from "react";
import { Input } from "@/components/ui/input";

/** 6-digit one-time code field; strips anything that is not a digit. */
export function OtpCodeInput({ onChange, ...props }: ComponentProps<typeof Input>) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
    onChange?.(event);
  };

  return (
    <Input
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      dir="ltr"
      className="text-center font-mono text-lg tracking-[0.4em]"
      {...props}
      onChange={handleChange}
    />
  );
}
