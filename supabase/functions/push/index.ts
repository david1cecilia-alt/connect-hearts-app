// Edge Function "push": envía notificaciones push a la pareja.
//
// La llaman:
//  - La base de datos (triggers y pg_cron) con la cabecera x-push-secret.
//  - La app, con el token del usuario, para la notificación de prueba.
//
// Las claves VAPID y el secreto viven en Supabase Vault y se leen con
// la función get_push_config() (solo accesible con service_role).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const TIME_ZONE = "Europe/Madrid";
const APP_ORIGIN = Deno.env.get("APP_ORIGIN") ?? "http://localhost:3000";
// Nombres (como están en authorized_members) cuyos estados se escriben en femenino, separados por comas.
const FEMININE_NAMES = (Deno.env.get("FEMININE_NAMES") ?? "").split(",").map((n) => n.trim()).filter(Boolean);

const MOODS: Record<string, { label: string; labelF: string; emoji: string }> = {
  happy: { label: "Feliz", labelF: "Feliz", emoji: "😄" },
  good: { label: "Bien", labelF: "Bien", emoji: "🙂" },
  calm: { label: "En calma", labelF: "En calma", emoji: "😌" },
  tired: { label: "Cansado", labelF: "Cansada", emoji: "😴" },
  sad: { label: "Triste", labelF: "Triste", emoji: "😢" },
  angry: { label: "Enfadado", labelF: "Enfadada", emoji: "😠" },
  sick: { label: "Enfermo", labelF: "Enferma", emoji: "🤒" },
  love: { label: "Enamorado", labelF: "Enamorada", emoji: "😍" },
};

type Payload = { title: string; body: string; url: string; tag: string };

let config: { webhook_secret: string; vapid_public: string; vapid_private: string } | null = null;
async function loadConfig() {
  if (config) return config;
  const { data, error } = await admin.rpc("get_push_config");
  if (error || !data?.[0]) throw new Error("No se pudo leer la configuración push");
  config = data[0];
  webpush.setVapidDetails(
    `mailto:noreply@${new URL(APP_ORIGIN).host}`,
    config!.vapid_public,
    config!.vapid_private,
  );
  return config!;
}

const ALLOWED_ORIGINS = [APP_ORIGIN, "http://localhost:5173", "http://127.0.0.1:5173"];
let corsOrigin = APP_ORIGIN;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": corsOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function displayName(userId: string) {
  const { data } = await admin.from("profiles").select("display_name").eq("id", userId).single();
  return data?.display_name ?? "Tu pareja";
}

async function partnerOf(userId: string) {
  const { data: me } = await admin
    .from("couple_members")
    .select("couple_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!me) return null;
  const { data: other } = await admin
    .from("couple_members")
    .select("user_id")
    .eq("couple_id", me.couple_id)
    .neq("user_id", userId)
    .maybeSingle();
  return other?.user_id ?? null;
}

/** Guarda el aviso en la bandeja de cada destinatario y deja solo los 30 últimos. */
async function logNotification(userIds: string[], payload: Payload) {
  try {
    const { error } = await admin.from("notification_log").insert(
      userIds.map((user_id) => ({
        user_id,
        title: payload.title,
        body: payload.body,
        url: payload.url,
        tag: payload.tag,
      })),
    );
    if (error) throw error;
    for (const user_id of userIds) {
      const { data: old } = await admin
        .from("notification_log")
        .select("id")
        .eq("user_id", user_id)
        .order("created_at", { ascending: false })
        .range(30, 200);
      if (old?.length) {
        await admin
          .from("notification_log")
          .delete()
          .in(
            "id",
            old.map((row) => row.id),
          );
      }
    }
  } catch (error) {
    // La bandeja no debe impedir que salga el push.
    console.error("notification_log", (error as Error).message ?? error);
  }
}

async function sendTo(
  userIds: string[],
  payload: Payload,
  ttl = 60 * 60 * 12,
  { log = true }: { log?: boolean } = {},
) {
  if (!userIds.length) return 0;
  // Los mensajes del chat no van a la bandeja: ya están en el chat.
  if (log && payload.tag !== "chat") await logNotification(userIds, payload);
  const { data: enabled } = await admin
    .from("profiles")
    .select("id")
    .in("id", userIds)
    .eq("notifications_enabled", true);
  const ids = (enabled ?? []).map((p) => p.id);
  if (!ids.length) return 0;
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", ids);
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (sub) => {
      // Registro de cada envío (sin datos sensibles) para poder diagnosticar.
      const device = `${sub.user_id.slice(0, 8)}@${new URL(sub.endpoint).host}#${sub.id.slice(0, 8)}`;
      try {
        const res = await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
          { TTL: ttl, urgency: payload.tag === "alert" ? "high" : "normal" },
        );
        sent++;
        console.log("push ok", payload.tag, device, res.statusCode);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        const detail = (error as { body?: string }).body ?? (error as Error).message;
        // 404/410: el dispositivo ya no existe o se dio de baja.
        if (status === 404 || status === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
          console.warn("push gone (subscription deleted)", payload.tag, device, status, detail);
        } else {
          console.error("push failed", payload.tag, device, status, detail);
        }
      }
    }),
  );
  if (!(subs ?? []).length) console.warn("push: no subscriptions for", ids);
  return sent;
}

// ---- Aviso insistente ---------------------------------------------------
// pg_cron llama cada 30 s (solo si hay algún aviso sin ver) y se repite la
// notificación hasta que se pulsa "Lo he visto" o pasan ALERT_REPEAT_MINUTES.
const ALERT_REPEAT_MINUTES = 5;

async function repeatPendingAlerts() {
  const now = Date.now();
  const { data: pending } = await admin
    .from("alerts")
    .select("sender_id, recipient_id, created_at")
    .is("read_at", null)
    .gte("created_at", new Date(now - ALERT_REPEAT_MINUTES * 60e3).toISOString())
    .lte("created_at", new Date(now - 20e3).toISOString())
    .order("created_at", { ascending: false });
  // Un solo recordatorio por destinatario, aunque haya varios avisos sin ver.
  const latest = new Map<string, { sender_id: string; created_at: string }>();
  for (const alert of pending ?? []) {
    if (!latest.has(alert.recipient_id)) latest.set(alert.recipient_id, alert);
  }
  let sent = 0;
  for (const [recipient, alert] of latest) {
    const name = await displayName(alert.sender_id);
    const minutes = Math.max(1, Math.round((now - new Date(alert.created_at).getTime()) / 60e3));
    sent += await sendTo(
      [recipient],
      {
        title: `💗 ${name} te sigue necesitando`,
        body: `Te avisó hace ${minutes} min. Abre Connect Hearts y pulsa «Lo he visto».`,
        url: "/",
        tag: "alert",
      },
      // Si el móvil está sin conexión, no tiene sentido entregarlo más tarde.
      60,
      { log: false },
    );
  }
  return sent;
}

// ---- Recordatorio diario ------------------------------------------------
function madridToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = parts.split("-").map(Number);
  return { y, m, d };
}

function addDays(date: { y: number; m: number; d: number }, days: number) {
  const t = new Date(Date.UTC(date.y, date.m - 1, date.d + days));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

// Un 29 de febrero se celebra el 28 en años no bisiestos.
function matches(row: { month: number; day: number }, date: { y: number; m: number; d: number }) {
  if (row.month === 2 && row.day === 29 && !isLeap(date.y)) return date.m === 2 && date.d === 28;
  return row.month === date.m && row.day === date.d;
}

function describe(row: { title: string; kind: string; year: number | null }, date: { y: number }) {
  if (!row.year) return row.title;
  const n = date.y - row.year;
  if (n <= 0) return row.title;
  if (row.kind === "birthday") return `${row.title} (cumple ${n})`;
  if (row.kind === "anniversary") return `${row.title} (${n} ${n === 1 ? "año" : "años"})`;
  return row.title;
}

const KIND_EMOJI: Record<string, string> = { birthday: "🎂", anniversary: "💞", other: "⭐" };

async function daily() {
  const today = madridToday();
  const tomorrow = addDays(today, 1);
  const { data: couples } = await admin.from("couples").select("id");
  let sent = 0;
  for (const couple of couples ?? []) {
    const { data: members } = await admin
      .from("couple_members")
      .select("user_id")
      .eq("couple_id", couple.id);
    const userIds = (members ?? []).map((m) => m.user_id);
    const { data: dates } = await admin
      .from("special_dates")
      .select("title, kind, month, day, year")
      .eq("couple_id", couple.id);
    for (const row of dates ?? []) {
      if (matches(row, today)) {
        sent += await sendTo(userIds, {
          title: `${KIND_EMOJI[row.kind] ?? "⭐"} ¡Hoy es el día!`,
          body: describe(row, today),
          url: "/agenda",
          tag: `date-${row.title}`,
        });
      } else if (matches(row, tomorrow)) {
        sent += await sendTo(userIds, {
          title: `${KIND_EMOJI[row.kind] ?? "⭐"} Mañana es especial`,
          body: describe(row, tomorrow),
          url: "/agenda",
          tag: `date-${row.title}`,
        });
      }
    }
    // Planes de la agenda de hoy (hora de Madrid).
    const { data: events } = await admin
      .from("events")
      .select("title, starts_at")
      .eq("couple_id", couple.id)
      .gte("starts_at", new Date(Date.now() - 6 * 3600e3).toISOString())
      .lte("starts_at", new Date(Date.now() + 30 * 3600e3).toISOString());
    const key = `${today.y}-${String(today.m).padStart(2, "0")}-${String(today.d).padStart(2, "0")}`;
    const todays = (events ?? []).filter(
      (e) =>
        new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(e.starts_at)) ===
        key,
    );
    if (todays.length) {
      const hour = (iso: string) =>
        new Intl.DateTimeFormat("es-ES", {
          timeZone: TIME_ZONE,
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(iso));
      sent += await sendTo(userIds, {
        title: "📅 Hoy tenemos plan",
        body: todays.map((e) => `${hour(e.starts_at)} · ${e.title}`).join("\n"),
        url: "/agenda",
        tag: "agenda-today",
      });
    }
  }
  return sent;
}

// ---- Mi horario ---------------------------------------------------------
const SCHEDULE_KINDS: Record<string, { label: string; emoji: string }> = {
  study: { label: "Estudio", emoji: "📚" },
  exam: { label: "Examen", emoji: "📝" },
  practice: { label: "Prácticas", emoji: "🩺" },
  work: { label: "Trabajo", emoji: "💼" },
  personal: { label: "Personal", emoji: "🌿" },
};

type ScheduleRow = {
  id: string;
  owner_id: string;
  kind: string;
  title: string | null;
  starts_at: string;
  ends_at: string;
  subjects?: { name: string } | { name: string }[] | null;
};

function madridTime(iso: string) {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function scheduleLabel(row: { kind: string; title: string | null }) {
  const kind = SCHEDULE_KINDS[row.kind]?.label ?? "Evento";
  return row.title ? `${kind} · ${row.title}` : kind;
}

/** Siguiente bloque del mismo dueño (para los avisos de descanso). */
async function nextItem(row: ScheduleRow) {
  const { data } = await admin
    .from("schedule_items")
    .select("id, owner_id, kind, title, starts_at, ends_at")
    .eq("owner_id", row.owner_id)
    .gte("starts_at", row.ends_at)
    .order("starts_at")
    .limit(1)
    .maybeSingle();
  return (data as ScheduleRow | null) ?? null;
}

/** Avisos que calcula la base de datos cada minuto (ver migraciones 0013 y 0014). */
async function scheduleNotifications(items: Array<{ item_id: string; kind: string }>) {
  const ids = [...new Set(items.map((i) => i.item_id))];
  if (!ids.length) return 0;
  const { data: rows } = await admin
    .from("schedule_items")
    .select("id, owner_id, kind, title, starts_at, ends_at, subjects(name)")
    .in("id", ids);
  const byId = new Map((rows ?? []).map((row: ScheduleRow) => [row.id, row]));
  let sent = 0;
  for (const { item_id, kind } of items) {
    const row = byId.get(item_id);
    if (!row) continue; // Se borró entre medias.
    const name = await displayName(row.owner_id);
    const start = madridTime(row.starts_at);
    const end = madridTime(row.ends_at);
    const tag = `sched-${row.id}-${kind}`;
    const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
    const exam = subject?.name || row.title || "Examen";
    const partnerSend = async (payload: Payload) => {
      const partner = await partnerOf(row.owner_id);
      return partner ? sendTo([partner], payload) : 0;
    };
    switch (kind) {
      case "study_start":
      case "study_start_quiet": {
        if (kind === "study_start") {
          sent += await sendTo([row.owner_id], {
            title: "💪📚 ¡Ánimo, a por ello!",
            body: `${scheduleLabel(row)} hasta las ${end}. Tú puedes ✨`,
            url: "/horario",
            tag,
          });
        }
        sent += await partnerSend({
          title: `📚 ${name} empieza a estudiar`,
          body: `Hasta las ${end}. Mejor no molestar 😅`,
          url: "/",
          tag,
        });
        break;
      }
      case "study_end":
      case "study_end_break": {
        const next = kind === "study_end_break" ? await nextItem(row) : null;
        sent += await sendTo([row.owner_id], {
          title: "🎉 ¡Bien hecho!",
          body: next
            ? `Has terminado de estudiar 👏 Descanso ☕ hasta las ${madridTime(next.starts_at)}.`
            : `${scheduleLabel(row)} terminado. ¡Buen trabajo! 👏✨`,
          url: "/horario",
          tag,
        });
        sent += await partnerSend({
          title: `✅ ${name} ha terminado de estudiar`,
          body: "Buen momento para escribirle 💬",
          url: "/chat",
          tag,
        });
        break;
      }
      case "study_break":
      case "break": {
        const next = await nextItem(row);
        if (!next) break;
        sent += await sendTo([row.owner_id], {
          title: "☕ Toca descanso",
          body: `Hasta las ${madridTime(next.starts_at)}: después, ${scheduleLabel(next)}.`,
          url: "/horario",
          tag,
        });
        break;
      }
      case "exam_eve":
        sent += await sendTo([row.owner_id], {
          title: "📝 Mañana tienes examen",
          body: `${exam} a las ${start}. ¡Mucho ánimo! 💪`,
          url: "/horario",
          tag,
        });
        break;
      case "exam_partner_eve":
        sent += await partnerSend({
          title: `📝 Mañana ${name} tiene examen`,
          body: `${exam} a las ${start}. Mándale ánimo 💪`,
          url: "/chat",
          tag,
        });
        break;
      case "exam_partner_soon":
        sent += await partnerSend({
          title: `📝 ${name} entra al examen en 15 min`,
          body: `${exam} · ${start}. Un sticker de ánimo ahora le viene genial 🍀`,
          url: "/chat",
          tag,
        });
        break;
      case "exam_luck":
        sent += await sendTo([row.owner_id], {
          title: "🍀 ¡Mucha suerte!",
          body: `${exam} empieza en 5 minutos. Lo vas a hacer genial ✨`,
          url: "/horario",
          tag,
        });
        break;
      // Avisos antiguos que aún pudieran estar en cola (antes de la migración 0014).
      case "exam_partner":
        sent += await partnerSend({
          title: `📝 Hoy ${name} tiene examen`,
          body: `${exam} a las ${start}. Mándale ánimo con un sticker 💪`,
          url: "/chat",
          tag,
        });
        break;
      case "soon": {
        const info = SCHEDULE_KINDS[row.kind] ?? { emoji: "⏰" };
        sent += await sendTo([row.owner_id], {
          title: row.kind === "exam" ? "📝 Examen en 15 minutos" : `${info.emoji} En 15 minutos`,
          body:
            row.kind === "exam"
              ? `${exam} · ${start}. ¡Tú puedes!`
              : `${scheduleLabel(row)} · ${start}–${end}`,
          url: "/horario",
          tag,
        });
        break;
      }
    }
  }
  return sent;
}

function formatHoursShort(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m}` : `${h} h`;
}

/** Domingo 20:00: horas de la semana por tipo y exámenes de la semana siguiente. */
async function scheduleWeekly() {
  const now = Date.now();
  const weekAgo = new Date(now - 7 * 86400e3).toISOString();
  const nextWeek = new Date(now + 8 * 86400e3).toISOString();
  const { data: members } = await admin.from("couple_members").select("user_id");
  let sent = 0;
  for (const { user_id } of members ?? []) {
    const { data: rows } = await admin
      .from("schedule_items")
      .select("kind, title, starts_at, ends_at")
      .eq("owner_id", user_id)
      .gte("ends_at", weekAgo)
      .lte("starts_at", nextWeek)
      .order("starts_at");
    const minutes: Record<string, number> = {};
    const exams: string[] = [];
    for (const row of rows ?? []) {
      const start = Math.max(new Date(row.starts_at).getTime(), Date.parse(weekAgo));
      const end = Math.min(new Date(row.ends_at).getTime(), now);
      if (end > start && row.kind !== "exam") {
        minutes[row.kind] = (minutes[row.kind] ?? 0) + (end - start) / 60e3;
      }
      if (row.kind === "exam" && new Date(row.starts_at).getTime() > now) {
        const day = new Intl.DateTimeFormat("es-ES", {
          timeZone: TIME_ZONE,
          weekday: "short",
          day: "numeric",
        }).format(new Date(row.starts_at));
        exams.push(`${row.title || "Examen"} (${day.replace(".", "")})`);
      }
    }
    const lines: string[] = [];
    const done = Object.entries(minutes)
      .sort((a, b) => b[1] - a[1])
      .map(([kind, total]) => `${SCHEDULE_KINDS[kind]?.emoji ?? "•"} ${formatHoursShort(total)}`);
    if (done.length) lines.push(`Esta semana: ${done.join(" · ")}`);
    if (exams.length) lines.push(`Próximos exámenes: ${exams.join(", ")}`);
    if (!lines.length) continue; // Nada que contar: no se molesta.
    sent += await sendTo([user_id], {
      title: "🗓️ Tu resumen de la semana",
      body: lines.join("\n"),
      url: "/horario",
      tag: "schedule-weekly",
    });
  }
  return sent;
}

// ---- Resúmenes semanal y mensual --------------------------------------------
type LocalDate = { y: number; m: number; d: number };

/** Instante UTC de las 00:00 en Madrid de una fecha local. */
function madridMidnight(date: LocalDate) {
  const guess = Date.UTC(date.y, date.m - 1, date.d);
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
    .formatToParts(new Date(guess))
    .reduce<Record<string, number>>((acc, part) => {
      if (part.type !== "literal") acc[part.type] = Number(part.value);
      return acc;
    }, {});
  const asUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour % 24, local.minute);
  return guess - (asUtc - guess);
}

const ZONES = [
  { name: "Ligera", from: 0 },
  { name: "Normal", from: 0.5 },
  { name: "Estudiante", from: 0.8 },
  { name: "Cargada", from: 1.1 },
  { name: "Brutal", from: 1.4 },
];

function isoDate(date: LocalDate) {
  return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
}

/** Lunes 9:00 (semana anterior) o día 1 a las 9:00 (mes anterior). */
async function scheduleSummary(period: "week" | "month") {
  const today = madridToday();
  let from: LocalDate;
  let to: LocalDate;
  if (period === "week") {
    const dow = (new Date(Date.UTC(today.y, today.m - 1, today.d)).getUTCDay() + 6) % 7;
    to = addDays(today, -dow);
    from = addDays(to, -7);
  } else {
    to = { y: today.y, m: today.m, d: 1 };
    from = today.m === 1 ? { y: today.y - 1, m: 12, d: 1 } : { y: today.y, m: today.m - 1, d: 1 };
  }
  const start = madridMidnight(from);
  const end = madridMidnight(to);
  const days = Math.round((end - start) / 86400e3);
  const { data: members } = await admin.from("couple_members").select("user_id");
  let sent = 0;
  for (const { user_id } of members ?? []) {
    const { data: rows } = await admin
      .from("schedule_items")
      .select("kind, starts_at, ends_at")
      .eq("owner_id", user_id)
      .gt("ends_at", new Date(start).toISOString())
      .lt("starts_at", new Date(end).toISOString());
    if (!rows?.length) continue; // Nada en el horario: no se molesta.
    let minutes = 0;
    for (const row of rows) {
      if (row.kind !== "study") continue;
      const a = Math.max(Date.parse(row.starts_at), start);
      const b = Math.min(Date.parse(row.ends_at), end);
      if (b > a) minutes += (b - a) / 60e3;
    }
    const hours = Math.round(minutes / 60);
    const { data: profile } = await admin
      .from("profiles")
      .select("weekly_goal_hours")
      .eq("id", user_id)
      .maybeSingle();
    const weekly = profile?.weekly_goal_hours ?? null;
    const goal = weekly ? Math.round((weekly * days) / 7) : null;
    const zone = goal ? ZONES.reduce((z, x) => (hours / goal >= x.from ? x : z), ZONES[0]) : null;
    const diff = goal ? hours - goal : 0;
    const label = period === "week" ? "de la semana" : "del mes";
    const extra = !goal
      ? "Pon tu objetivo 🎯 en Mi horario para ver tu nivel."
      : diff < 0
        ? `Objetivo ${goal} h: te faltaron ${-diff} h.`
        : diff > 0
          ? `Objetivo ${goal} h: te pasaste ${diff} h 🔥`
          : `Objetivo ${goal} h: ¡clavado! 🎯`;
    sent += await sendTo([user_id], {
      title: `📚 Tu resumen ${label}${zone ? `: ${zone.name}` : ""}`,
      body: `${hours} h de estudio. ${extra} Mira tu pila de libros 📖`,
      url: `/resumen?periodo=${period === "week" ? "semana" : "mes"}&desde=${isoDate(from)}`,
      tag: `summary-${period}`,
    });
  }
  return sent;
}

// ---- Entrada ------------------------------------------------------------
Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  corsOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : APP_ORIGIN;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let cfg;
  try {
    cfg = await loadConfig();
  } catch (error) {
    console.error(error);
    return json({ error: "config" }, 500);
  }
  const body = await req.json().catch(() => ({}));
  const secret = req.headers.get("x-push-secret");

  // Notificación de prueba pedida desde la app por el propio usuario.
  if (!secret && body?.type === "test") {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "auth" }, 401);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: "auth" }, 401);
    const sent = await sendTo(
      [data.user.id],
      {
        title: "🔔 Notificaciones activadas",
        body: "Así te avisará Connect Hearts.",
        url: "/ajustes",
        tag: "test",
      },
      60 * 60 * 12,
      { log: false },
    );
    return json({ sent });
  }

  if (!secret || !safeEqual(secret, cfg.webhook_secret)) return json({ error: "auth" }, 401);

  const record = body?.record ?? {};
  let sent = 0;
  switch (body?.type) {
    case "alert": {
      const name = await displayName(record.sender_id);
      sent = await sendTo([record.recipient_id], {
        title: `💗 ${name} te necesita`,
        body: "Te ha enviado un aviso. Abre Connect Hearts y pulsa «Lo he visto».",
        url: "/",
        tag: "alert",
      });
      break;
    }
    case "message": {
      const partner = await partnerOf(record.author_id);
      if (partner) {
        const name = await displayName(record.author_id);
        const text = String(record.text ?? "");
        sent = await sendTo([partner], {
          title: `💬 ${name}`,
          body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
          url: "/chat",
          tag: "chat",
        });
      }
      break;
    }
    case "mood": {
      const partner = await partnerOf(record.id);
      const mood = MOODS[record.mood];
      if (partner && mood) {
        const name = await displayName(record.id);
        sent = await sendTo([partner], {
          title: `${mood.emoji} ${name} está: ${FEMININE_NAMES.includes(name) ? mood.labelF : mood.label}`,
          body: "Ha cambiado su estado.",
          url: "/",
          tag: "mood",
        });
      }
      break;
    }
    case "alert_repeat":
      sent = await repeatPendingAlerts();
      break;
    case "daily":
      sent = await daily();
      break;
    case "schedule":
      sent = await scheduleNotifications(Array.isArray(body?.items) ? body.items : []);
      break;
    case "schedule_weekly":
      sent = await scheduleWeekly();
      break;
    case "schedule_summary":
      sent = await scheduleSummary(body?.period === "month" ? "month" : "week");
      break;
    default:
      return json({ error: "type" }, 400);
  }
  return json({ sent });
});
