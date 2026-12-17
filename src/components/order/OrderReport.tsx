"use client";
import { RiDownload2Line, RiFilePdf2Line } from "react-icons/ri";
import { GROUPS, type OrderTask, type TaskGroup } from "~/lib/order-view";
import { StatusPill } from "./StatusPill";

export function OrderReport({
  name,
  tasks,
  finished,
  onCsv,
}: {
  name: string;
  tasks: OrderTask[];
  finished: boolean;
  onCsv: () => void;
}) {
  const count = (list: OrderTask[], ...groups: TaskGroup[]) =>
    list.filter((task) => groups.includes(task.group)).length;
  const kinds = [
    ["Open forms", tasks.filter((task) => !task.account)],
    ["Account sites", tasks.filter((task) => task.account)],
  ] as const;
  const listed = tasks
    .filter((task) => task.group === "live" || task.group === "review")
    .sort((a, b) => a.site.localeCompare(b.site));
  return (
    <div className="od-tab od-report">
      <h2>Final report</h2>
      <p className="od-print-only">{name} on GetLaunched</p>
      <p className="od-muted">
        {finished
          ? "Every directory has been tried. Listings can still go live, and this report keeps up."
          : "Updates as we submit. We’ll email you when every directory is done."}
      </p>
      <div className="od-actions">
        <button
          type="button"
          className="od-primary"
          onClick={() => window.print()}
        >
          <RiFilePdf2Line /> Save as PDF
        </button>
        <button type="button" className="od-button" onClick={onCsv}>
          <RiDownload2Line /> CSV
        </button>
      </div>
      <dl className="od-totals">
        {GROUPS.map((group) => (
          <div key={group.key}>
            <dd>{count(tasks, group.key)}</dd>
            <dt>{group.label}</dt>
          </div>
        ))}
      </dl>
      <div className="od-scroll">
        <table className="od-kinds">
          <thead>
            <tr>
              <th scope="col">Kind</th>
              <th scope="col">Submitted</th>
              <th scope="col">In progress</th>
              <th scope="col">Couldn’t list</th>
              <th scope="col">Success rate</th>
            </tr>
          </thead>
          <tbody>
            {kinds.map(([label, list]) => {
              const good = count(list, "live", "review");
              const tried = good + count(list, "failed");
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{good}</td>
                  <td>{count(list, "progress")}</td>
                  <td>{count(list, "failed")}</td>
                  <td>
                    {tried ? `${Math.round((good / tried) * 100)}%` : "–"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h3>Where you’re live or submitted ({listed.length})</h3>
      <ul className="od-report-list">
        {listed.map((task) => (
          <li key={task.id}>
            <span>{task.site}</span>
            <StatusPill task={task} />
            {task.listingUrl ? (
              <a href={task.listingUrl} target="_blank" rel="noreferrer">
                {task.domain}
              </a>
            ) : (
              <small>{task.proof ? "Proof saved" : task.domain}</small>
            )}
          </li>
        ))}
      </ul>
      {!listed.length && <p className="od-empty">Nothing submitted yet.</p>}
    </div>
  );
}
