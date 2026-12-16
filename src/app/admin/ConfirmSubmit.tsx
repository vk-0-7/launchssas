"use client";

import { useFormStatus } from "react-dom";

/** A submit button that asks first (when `confirm` is set) and shows progress. */
export function ConfirmSubmit({
  children,
  confirm,
  tone = "plain",
}: {
  children: React.ReactNode;
  confirm?: string;
  tone?: "plain" | "danger" | "primary";
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={"admin-button " + tone}
      disabled={pending}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}
