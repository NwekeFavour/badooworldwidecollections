import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { LogoMark } from "@/components/Logo";

interface AuthShellProps {
  variant?: "customer" | "admin";
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

// Centered, single-column sign-in card (iOS settings-sheet feel)
export function AuthShell({
  variant = "customer",
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="relative grid min-h-svh place-items-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,59,48,0.14),transparent)]" />
      <div className="relative w-full max-w-sm">
        <Link
          to={"/"}
          className={"flex justify-center items-center gap-2"}
          aria-label="badooworldwide home"
        >
          <span className="font-display md:text-[32px] text-[23px] font-extrabold tracking-tight">
            badoo
            <span className="font-medium text-muted-foreground">worldwide</span>
          </span>
        </Link>
        {variant === "admin" && (
          <p className="mx-auto mt-5 flex w-fit items-center gap-1.5 rounded-full bg-black/[0.06] px-3 py-1 text-xs font-semibold">
            <Lock className="size-3" /> Admin
          </p>
        )}
        <h1
          className={`text-center font-display text-3xl font-extrabold tracking-[-0.035em] ${variant === "admin" ? "mt-3" : "mt-6"}`}
        >
          {title}
        </h1>
        <p className="mt-2 text-center text-muted-foreground">{subtitle}</p>
        <div className="mt-8 rounded-[28px] border border-black/[0.04] bg-card p-6 shadow-[0_10px_40px_rgba(0,0,0,0.06)]">
          {children}
        </div>
        {footer && (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
