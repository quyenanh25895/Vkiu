"use client";

import type { ReactNode } from "react";

interface ConfirmSubmitButtonProps {
  confirmMessage: string;
  className?: string;
  title?: string;
  children: ReactNode;
}

export function ConfirmSubmitButton({
  confirmMessage,
  className,
  title,
  children,
}: ConfirmSubmitButtonProps) {
  return (
    <button
      type="submit"
      title={title}
      className={className}
      onClick={(e) => {
        if (!window.confirm(confirmMessage)) {
          e.preventDefault();
        }
      }}
    >
      {children}
    </button>
  );
}
