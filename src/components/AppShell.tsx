import { useRef, type ReactNode } from "react";
import { CeeNav } from "./CeeNav";
import { CeeHeader } from "./cee/ui";
import { PullToRefresh } from "./PullToRefresh";
import { Toaster } from "./ui/sonner";

/** Frame around every student screen: header, navigation and a centred column. */
export function AppShell({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F8F7FC] md:pl-[232px]">
      <CeeHeader />
      <CeeNav />
      <PullToRefresh area={main} />
      <main ref={main} className="mx-auto w-full min-w-0 max-w-2xl px-4 pb-28 min-h-screen pt-[calc(76px+env(safe-area-inset-top))] md:max-w-4xl md:px-8 md:pb-12">{children}</main>
      <Toaster position="top-center" />
    </div>
  );
}
