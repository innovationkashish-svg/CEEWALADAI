import type { ReactNode } from "react";
import { CeeNav } from "./CeeNav";
import { CeeHeader } from "./cee/ui";
import { Toaster } from "./ui/sonner";

/** Frame around every student screen: header, navigation and a centred column. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F2F6F6] md:pl-[232px]">
      <CeeHeader />
      <CeeNav />
      <main className="mx-auto w-full min-w-0 max-w-2xl px-4 pb-28 pt-[calc(76px+env(safe-area-inset-top))] md:max-w-4xl md:px-8 md:pb-12">{children}</main>
      <Toaster position="top-center" />
    </div>
  );
}
