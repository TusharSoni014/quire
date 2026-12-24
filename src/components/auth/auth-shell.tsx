import Link from "next/link";

import { Stitches } from "@/components/book";
import { Logo } from "@/components/logo";

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-lilac">
      <header className="px-6 py-5">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[8vh] pb-16">
        <div className="w-full max-w-sm">
          {/* The inside of a cover: cloth at the spine, a white sheet beside it. */}
          <div data-cloth="bottle" className="relative overflow-hidden rounded-r-lg rounded-l-sm bg-card py-7 pr-6 pl-12 sm:py-9 sm:pr-8 sm:pl-14">
            <span className="absolute inset-y-0 left-0 flex w-6 justify-center bg-(--cloth) py-1">
              <Stitches />
            </span>
            <h1 className="font-heading text-3xl leading-none font-bold tracking-tight">{title}</h1>
            {description ? (
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{description}</p>
            ) : null}
            {children ? <div className="mt-6">{children}</div> : null}
          </div>
          {footer ? <p className="mt-5 text-center text-sm text-foreground">{footer}</p> : null}
        </div>
      </main>
    </div>
  );
}
