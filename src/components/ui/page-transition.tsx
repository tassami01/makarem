import { ViewTransition, type ReactNode } from "react";

/** Soft cross-fade between pages. Put it in each page (layouts persist, so enter/exit never fire there). */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-fade" exit="page-fade" default="none">
      {children}
    </ViewTransition>
  );
}
