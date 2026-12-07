import { ArrowUpRight } from "lucide-react";

/** Round arrow inside pill buttons (".btn ... <ArrowBadge />"). */
export function ArrowBadge() {
  return (
    <span className="btn-arrow" aria-hidden="true">
      <ArrowUpRight size={15} strokeWidth={1.5} />
    </span>
  );
}
