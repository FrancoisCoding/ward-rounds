import { Activity, BookOpen, Gamepad2 } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import { PfpDropdown } from "./pfp";
import { accountSession } from "@/lib/server/account-session";
import { createSupabase } from "@/lib/server/supabase";

export async function SiteHeader({ current }: { current?: "study" | "sample" }) {
  const supabase = await createSupabase();
  const { data } = supabase
    ? await supabase.auth.getUser()
    : { data: { user: null } };
  const account = accountSession(data.user, Boolean(supabase));
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="site-brand">
          <span className="site-brand-icon">
            <Activity aria-hidden="true" />
          </span>
          <span>Ward Rounds</span>
        </Link>
        <nav
          aria-label="Main navigation"
          className="flex items-center gap-1 sm:gap-2"
        >
          <Button
            asChild
            variant={current === "study" ? "secondary" : "ghost"}
            className="min-h-11 px-2.5 sm:px-4"
          >
            <Link
              href="/study"
              aria-current={current === "study" ? "page" : undefined}
            >
              <BookOpen aria-hidden="true" className="hidden sm:block" />
              <span className="sm:hidden" aria-hidden="true">
                Library
              </span>
              <span className="sr-only sm:not-sr-only">Study library</span>
            </Link>
          </Button>
          <Button
            asChild
            variant={current === "sample" ? "secondary" : "ghost"}
            className="min-h-11 px-2.5 sm:px-4"
          >
            <Link
              href="/sample"
              aria-current={current === "sample" ? "page" : undefined}
            >
              <Gamepad2 aria-hidden="true" className="hidden sm:block" />
              Sample ward
            </Link>
          </Button>
          {data.user ? <PfpDropdown account={account} /> : null}
        </nav>
      </div>
    </header>
  );
}
