import type { ElementType } from "react";

/** Uppercase display headline with an italic gold accent word in the middle. */
export function Headline({
  a,
  accent,
  b,
  as: Tag = "h2",
  className = "",
}: {
  a: string;
  accent?: string;
  b?: string;
  as?: ElementType;
  className?: string;
}) {
  return (
    <Tag className={`headline ${className}`}>
      {a}
      {accent && (
        <>
          {" "}
          <span className="accent">{accent}</span>
        </>
      )}
      {b && <> {b}</>}
    </Tag>
  );
}
