import { createFileRoute, Navigate } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

/**
 * The admin panel's address. It keeps casual visitors out of the way, nothing more: the password is what protects it.
 * The Android app is built with VITE_API_BASE_URL, so the panel's code never ships inside it.
 */
const AdminPage = import.meta.env.VITE_API_BASE_URL ? null : lazy(() => import("@/components/admin/AdminPage"));

export const Route = createFileRoute("/p1c10")({
  head: () => ({ meta: [{ title: "CEE Wala Dai" }] }),
  component: () => AdminPage ? <Suspense fallback={null}><AdminPage /></Suspense> : <Navigate to="/" replace />,
});
