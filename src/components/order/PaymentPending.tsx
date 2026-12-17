"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Shown after checkout until the payment webhook arrives. */
export function PaymentPending() {
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (tries > 30) setSlow(true);
      else router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <p className="od-card od-notice" role="status">
      {slow
        ? "We haven’t received your payment confirmation yet. If you completed checkout, refresh this page in a few minutes or contact us."
        : "Confirming your payment… this page updates by itself."}
    </p>
  );
}
