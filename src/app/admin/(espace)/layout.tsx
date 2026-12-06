import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { requireStaff } from "@/lib/admin/auth";
import { AdminNavLinks, AdminNavStatic, PublicSiteLink } from "@/components/admin/nav";
import { FullscreenToggle, LiveClock } from "@/components/admin/live";
import { signOut } from "../actions";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[250px_1fr]">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-e border-gold/15 bg-night/80 lg:flex">
        <div className="px-6 pb-6 pt-7">
          <p className="display text-xl tracking-[0.3em] text-ivory">MAKAREM</p>
          <p className="mt-1 text-[0.58rem] uppercase tracking-[0.36em] text-gold">Gestion</p>
        </div>
        <nav className="flex flex-col gap-0.5" aria-label="Gestion">
          <Suspense fallback={<AdminNavStatic />}>
            <AdminNavLinks />
          </Suspense>
        </nav>
        <div className="mt-auto border-t border-gold/10 py-3">
          <PublicSiteLink />
          <Suspense fallback={<div className="h-20" />}>
            <StaffBadge />
          </Suspense>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-gold/15 bg-ink/90 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4 px-5 py-3 md:px-8">
            <p className="display text-lg tracking-[0.3em] text-ivory lg:hidden">MAKAREM</p>
            <div className="hidden lg:block">
              <LiveClock />
            </div>
            <div className="flex items-center gap-3">
              <FullscreenToggle />
              <form action={signOut} className="lg:hidden">
                <button type="submit" aria-label="Déconnexion" className="inline-flex h-9 w-9 items-center justify-center text-sand hover:text-danger">
                  <LogOut size={16} strokeWidth={1.4} />
                </button>
              </form>
            </div>
          </div>
          <nav className="flex overflow-x-auto border-t border-gold/10 lg:hidden" aria-label="Gestion">
            <Suspense fallback={<AdminNavStatic compact />}>
              <AdminNavLinks compact />
            </Suspense>
          </nav>
        </header>
        <main className="px-5 py-8 md:px-8 md:py-10">{children}</main>
      </div>
    </div>
  );
}

async function StaffBadge() {
  const { staff } = await requireStaff();
  return (
    <div className="px-6 pt-3">
      <p className="truncate text-sm text-ivory">{staff.name}</p>
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-mist">{staff.role === "owner" ? "Propriétaire" : "Réception"}</p>
      <form action={signOut} className="mt-3">
        <button type="submit" className="inline-flex items-center gap-2 text-[0.7rem] uppercase tracking-[0.16em] text-sand hover:text-danger">
          <LogOut size={14} strokeWidth={1.4} /> Déconnexion
        </button>
      </form>
    </div>
  );
}
