"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { BellRing, Check, X, Sparkles } from "lucide-react";
import type { LiveEventPayload, PingNotification } from "@/lib/types";
import { playPingChime } from "@/lib/sound";
import { formatTime12h } from "@/lib/format";
import { useLanguage } from "./LanguageProvider";

interface LivePingContextValue {
  connected: boolean;
  soundEnabled: boolean;
  toggleSound: () => void;
  notifications: PingNotification[];
  unreadCount: number;
  lastEventAt: number;
  refreshNotifications: () => Promise<void>;
  markAllRead: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  triggerTestPing: () => Promise<void>;
  requestDesktopNotifications: () => Promise<void>;
  desktopPermission: NotificationPermission | "unsupported";
}

const LivePingContext = createContext<LivePingContextValue | null>(null);

export function useLivePing() {
  const ctx = useContext(LivePingContext);
  if (!ctx) {
    throw new Error("useLivePing must be used inside LivePingProvider");
  }
  return ctx;
}

interface ActiveToast {
  id: string;
  notification: PingNotification;
}

export function LivePingProvider({ children }: { children: React.ReactNode }) {
  const { locale, t } = useLanguage();
  const [connected, setConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifications, setNotifications] = useState<PingNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastEventAt, setLastEventAt] = useState<number>(() => Date.now());
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const [desktopPermission, setDesktopPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");

  const soundRef = useRef(soundEnabled);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setDesktopPermission(window.Notification.permission);
    } else {
      setDesktopPermission("unsupported");
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore network error
    }
  }, []);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const quickConfirmFromToast = useCallback(
    async (toastId: string, reservationId: string) => {
      try {
        await fetch(`/api/reservations/${reservationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "confirmed" }),
        });
        dismissToast(toastId);
        setLastEventAt(Date.now());
      } catch {
        // ignore
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      es = new EventSource("/api/events");

      es.onopen = () => {
        setConnected(true);
      };

      es.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as LiveEventPayload;
          if (payload.event === "connected") {
            setConnected(true);
            return;
          }

          setLastEventAt(Date.now());
          refreshNotifications();

          if (
            (payload.event === "reservation_created" ||
              payload.event === "ping") &&
            payload.notification
          ) {
            if (soundRef.current) {
              playPingChime();
            }

            const toastId = `${payload.notification.id}_${Date.now()}`;
            setToasts((prev) => [
              { id: toastId, notification: payload.notification! },
              ...prev.slice(0, 3),
            ]);

            setTimeout(() => {
              setToasts((prev) => prev.filter((t) => t.id !== toastId));
            }, 9000);

            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              window.Notification.permission === "granted"
            ) {
              try {
                new window.Notification(payload.notification.title, {
                  body: payload.notification.message,
                });
              } catch {
                // ignore
              }
            }
          }
        } catch {
          // ignore
        }
      };

      es.onerror = () => {
        setConnected(false);
        es?.close();
        reconnectTimer = setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
    };
  }, [refreshNotifications]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) playPingChime();
      return next;
    });
  }, []);

  const markAllRead = useCallback(async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await refreshNotifications();
  }, [refreshNotifications]);

  const markRead = useCallback(
    async (id: string) => {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await refreshNotifications();
    },
    [refreshNotifications]
  );

  const triggerTestPing = useCallback(async () => {
    if (soundRef.current) {
      playPingChime();
    }
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
  }, []);

  const requestDesktopNotifications = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await window.Notification.requestPermission();
    setDesktopPermission(perm);
  }, []);

  return (
    <LivePingContext.Provider
      value={{
        connected,
        soundEnabled,
        toggleSound,
        notifications,
        unreadCount,
        lastEventAt,
        refreshNotifications,
        markAllRead,
        markRead,
        triggerTestPing,
        requestDesktopNotifications,
        desktopPermission,
      }}
    >
      {children}

      {/* Floating Atelier Travertine & Bronze Incoming Ping Toasts */}
      <div
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
        aria-live="polite"
      >
        {toasts.map(({ id, notification }) => (
          <div
            key={id}
            className="pointer-events-auto rounded-2xl border border-[#894D0D]/35 bg-[#FFFFFF]/95 backdrop-blur-xl shadow-[0_24px_60px_-16px_rgba(26,23,21,0.22)] p-4 animate-in slide-in-from-right-6 fade-in duration-300"
          >
            <div className="flex items-start gap-3">
              <div className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFDCC2]/60 text-[#894D0D] border border-[#894D0D]/25">
                <BellRing className="h-4 w-4 animate-bounce" />
                <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#B87333] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#894D0D]" />
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#894D0D] flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> {t.ping.livePing}
                  </span>
                  <button
                    onClick={() => dismissToast(id)}
                    className="text-[#857467] hover:text-[#1C1C19] transition-colors"
                    aria-label={t.ping.dismiss}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-0.5 text-sm font-bold text-[#1C1C19] truncate">
                  {notification.title}
                </p>
                <p className="mt-1 text-xs text-[#524439] leading-relaxed">
                  {notification.message}
                </p>

                {notification.reservation && (
                  <div className="mt-3 flex items-center gap-2">
                    {notification.reservation.status === "pending" && (
                      <button
                        onClick={() =>
                          quickConfirmFromToast(
                            id,
                            notification.reservation!.id
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A1715] px-3 py-1.5 text-xs font-semibold text-[#F4F0EB] hover:bg-[#894D0D] transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t.ping.confirmSlot}
                      </button>
                    )}
                    <span className="text-[11px] font-mono text-[#524439]">
                      {formatTime12h(
                        notification.reservation.start_time,
                        locale
                      )}{" "}
                      • {notification.reservation.booking_code}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </LivePingContext.Provider>
  );
}
