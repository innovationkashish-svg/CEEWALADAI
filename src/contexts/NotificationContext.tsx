/**
 * Notification Context
 * - localStorage persistence per user
 * - real-time via events from other parts of the app
 * - sorted newest first
 * - navigation support via link field
 */

import {
  createContext, useContext, useState,
  useEffect, useCallback, type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { showTrayNotification } from "@/lib/nativeTray";

/* ── Types ─────────────────────────────────────────────── */
export type NotificationType = "quiz" | "note" | "system";

export interface Notification {
  id:        string;
  type:      NotificationType;
  title:     string;
  body:      string;
  time:      string;        // ISO string
  read:      boolean;
  link?:     string;        // route to navigate on tap
  userId:    string;        // owner's user id
}

interface NotificationContextType {
  notifications:  Notification[];
  unreadCount:    number;
  add:            (n: Omit<Notification, "id" | "time" | "read" | "userId"> & { id?: string; time?: string }) => void;
  markRead:       (id: string) => void;
  markAllRead:    () => void;
  remove:         (id: string) => void;
  clearAll:       () => void;
}

/* ── Helpers ────────────────────────────────────────────── */
const BASE_KEY = "ceewala_notifications";
const SEEN_KEY = "ceewala_notification_seen";

function storageKey(userId: string) {
  return `${BASE_KEY}_${userId}`;
}

function lsLoad(userId: string): Notification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function lsSave(userId: string, data: Notification[]) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(storageKey(userId), JSON.stringify(data)); } catch {}
}

function wasSeen(userId: string, id: string) {
  try { return JSON.parse(localStorage.getItem(`${SEEN_KEY}_${userId}`) || "[]").includes(id); } catch { return false; }
}

function rememberSeen(userId: string, id: string) {
  try {
    const key = `${SEEN_KEY}_${userId}`;
    const ids: string[] = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify([id, ...ids.filter(value => value !== id)].slice(0, 100)));
  } catch {}
}

export function relativeTime(iso: string): string {
  if (typeof window === "undefined") return ""; // SSR — don't compute time
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60)  return "just now";
  const m = Math.floor(s / 60);
  if (m < 60)  return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24)  return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

/* ── Context ────────────────────────────────────────────── */
const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);

  /* Load local history and receive safe public realtime broadcasts. */
  useEffect(() => {
    if (!user) { setNotifications([]); return; }
    const stored = lsLoad(user.id).filter(n => !n.id.startsWith("seed-"));
    setNotifications(stored.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()));
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const receive = (value: any) => {
      if (!value?.id || !value?.title || !value?.message) return;
      if (value.audience === "selected" && Array.isArray(value.selectedUserIds) && !value.selectedUserIds.map(String).includes(String(user.id))) return;
      const item: Notification = { id: String(value.id), type: (value.type || "system") as NotificationType, title: String(value.title), body: String(value.message), time: String(value.sentAt || new Date().toISOString()), read: false, link: value.link || undefined, userId: user.id };
      if (wasSeen(user.id, item.id)) return;
      rememberSeen(user.id, item.id);
      setNotifications(prev => prev.some(n => n.id === item.id) ? prev : [item, ...prev].slice(0, 50));
      if ((window as any).Capacitor?.isNativePlatform?.()) void showTrayNotification({ id: item.id, title: item.title, body: item.body, link: item.link, imageUrl: value.imageUrl || undefined });
      else if ("Notification" in window && window.Notification.permission === "granted") new window.Notification(item.title, { body: item.body, icon: "/logo.png", badge: "/logo.png", data: { url: item.link || "/" } });
    };
    const loadLatest = async () => {
      const { data } = await client.from("app_settings").select("value").eq("key", "notification_broadcast").maybeSingle();
      if (data?.value) { try { receive(typeof data.value === "string" ? JSON.parse(data.value) : data.value); } catch {} }
    };
    void loadLatest();
    const channel = client.channel(`notification-broadcast-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "app_settings", filter: "key=eq.notification_broadcast" }, (payload: any) => { try { const value = payload.new?.value; receive(typeof value === "string" ? JSON.parse(value) : value); } catch {} }).subscribe();
    return () => { void client.removeChannel(channel); };
  }, [user?.id]);

  /* Persist on change */
  useEffect(() => {
    if (!user) return;
    lsSave(user.id, notifications);
  }, [notifications, user?.id]);


  const add = useCallback((n: Omit<Notification, "id" | "time" | "read" | "userId"> & { id?: string; time?: string }) => {
    if (!user) return;
    const id = n.id || `notif_${Date.now()}`;
    if (wasSeen(user.id, id)) return;
    rememberSeen(user.id, id);
    const newN: Notification = {
      ...n,
      id,
      time:   n.time || new Date().toISOString(),
      read:   false,
      userId: user.id,
    };
    setNotifications(prev => prev.some(item => item.id === id) ? prev : [newN, ...prev].slice(0, 50));
  }, [user]);

  const markRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  }, [user?.id]);

  const remove = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
  }, [user?.id]);

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <NotificationContext.Provider value={{
      notifications, unreadCount,
      add, markRead, markAllRead, remove, clearAll,
    }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used inside <NotificationProvider>");
  return ctx;
}



