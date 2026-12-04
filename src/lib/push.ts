import { supabase } from "@/integrations/supabase/client";

// Clave pública VAPID (es pública por diseño; la privada vive en Supabase Vault).
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "";

export type PushStatus =
  | "unsupported" // el navegador no admite push
  | "ios-install" // iPhone/iPad: hay que instalar la app en la pantalla de inicio
  | "denied" // el usuario bloqueó los permisos
  | "off" // disponible pero no activado en este dispositivo
  | "on"; // este dispositivo recibe notificaciones

function isIOS() {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function supported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function getPushStatus(): Promise<PushStatus> {
  if (typeof window === "undefined") return "unsupported";
  if (isIOS() && !isStandalone()) return "ios-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Pide permiso, suscribe este dispositivo y lo guarda para la cuenta actual. */
export async function enablePush(): Promise<PushStatus> {
  const status = await getPushStatus();
  if (status === "unsupported" || status === "ios-install" || status === "denied") return status;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));
  const json = sub.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", {
    _endpoint: sub.endpoint,
    _p256dh: json.keys?.["p256dh"] ?? "",
    _auth: json.keys?.["auth"] ?? "",
    _user_agent: navigator.userAgent,
  });
  if (error) throw error;
  return "on";
}

/** Da de baja este dispositivo (por ejemplo, al cerrar sesión). */
export async function disablePush() {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/**
 * Sin sesión abierta este dispositivo no debe recibir avisos de nadie.
 * Se da de baja en el navegador; el servidor borra la suscripción al recibir
 * el error 410 la próxima vez que intente enviar.
 */
export async function unsubscribeWithoutSession() {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  await sub?.unsubscribe();
}

/** Re-asocia la suscripción existente a la cuenta actual (cambio de cuenta en el mismo navegador). */
export async function syncPushSubscription() {
  if ((await getPushStatus()) === "on") await enablePush().catch(() => undefined);
}

export async function sendTestNotification() {
  const { data, error } = await supabase.functions.invoke<{ sent: number }>("push", {
    body: { type: "test" },
  });
  if (error) throw error;
  return data?.sent ?? 0;
}
