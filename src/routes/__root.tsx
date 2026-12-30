import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Link, Navigate, Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { AppSettingsProvider } from "@/contexts/AppSettingsContext";
import { NativePushBridge } from "@/components/NativePushBridge";
import { BackButtonManager } from "@/components/BackButtonManager";
import { OfflineBanner } from "@/components/OfflineBanner";
import { AppControlGate } from "@/components/AppControlGate";
import { SocialReturn } from "@/components/auth/SocialReturn";

const primary = "inline-flex items-center justify-center rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white hover:bg-brand-800";

function NotFoundComponent() {
  return (
    <main className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">This page doesn't exist</h1>
        <p className="mt-2 text-sm text-slate-500">The link may be old or mistyped.</p>
        <Link to="/" className={`${primary} mt-6`}>Go to Home</Link>
      </div>
    </main>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  useEffect(() => { console.error("Screen crashed:", error); }, [error]);
  return (
    <main className="grid min-h-screen place-items-center px-6 text-center">
      <div className="max-w-md">
        <h1 className="text-2xl font-extrabold text-slate-900">This screen didn't load</h1>
        <p className="mt-2 text-sm text-slate-500">Your progress is saved. Try again, or go back to Home.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => { void router.invalidate(); reset(); }} className={primary}>Try again</button>
          <a href="/" className="inline-flex items-center rounded-xl border border-brand-200 bg-white px-5 py-3 text-sm font-bold text-brand-700">Go to Home</a>
        </div>
        {import.meta.env.DEV && <pre className="mt-6 max-h-60 overflow-auto rounded-xl bg-white p-3 text-left text-xs text-slate-600">{error?.stack ?? String(error)}</pre>}
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({ meta: [{ title: "CEE Wala Dai" }] }),
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const PUBLIC_ROUTES = ["/login", "/signup", "/forgot-password", "/delete-account", "/p1c10"];

/** Everything except the sign-in pages needs an account or guest mode. */
function AuthGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, isGuest } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isPublic = PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (!isPublic && !isAuthenticated && !isGuest) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <HeadContent />
      <AuthProvider>
        <AppSettingsProvider>
          <NotificationProvider>
            <NativePushBridge />
            <BackButtonManager />
            <OfflineBanner />
            <SocialReturn />
            <AppControlGate>
              <AuthGuard>
                <Outlet />
              </AuthGuard>
            </AppControlGate>
          </NotificationProvider>
        </AppSettingsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
