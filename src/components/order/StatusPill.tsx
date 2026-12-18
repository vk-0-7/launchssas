import {
  RiCheckLine,
  RiCloseLine,
  RiLoader4Line,
  RiMailLine,
  RiSendPlaneLine,
  RiTimeLine,
} from "react-icons/ri";
import type { OrderTask } from "~/lib/order-view";

export function StatusPill({ task }: { task: OrderTask }) {
  if (task.needsEmail)
    return (
      <span className="od-pill" data-tone="wait">
        <RiMailLine aria-hidden="true" />
        Needs your email
      </span>
    );
  const [Icon, label] = {
    live: [RiCheckLine, "Live"] as const,
    review: [RiSendPlaneLine, "Submitted, in review"] as const,
    progress: [
      task.running ? RiLoader4Line : RiTimeLine,
      {
        running: "Submitting now",
        retry: "Retrying soon",
        team: "With our team",
        queued: "Queued",
      }[task.stage ?? "queued"],
    ] as const,
    failed: [RiCloseLine, "Couldn’t list"] as const,
  }[task.group];
  return (
    <span
      className="od-pill"
      data-tone={task.group}
      data-running={task.running || undefined}
    >
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}
