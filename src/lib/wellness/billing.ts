import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { FREE_MONTHLY_CHECKINS } from "@/lib/wellness/plans";
import type { MembershipView } from "@/lib/wellness/types";

const intervalSchema = z.object({
  interval: z.enum(["month", "year"]),
});

const renewalSchema = z.object({
  cancel: z.boolean(),
});

type MembershipRow = {
  user_id: string;
  plan: string;
  status: string;
  billing_interval: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: unknown;
  cancel_at_period_end: boolean;
};

type Sql = Awaited<ReturnType<typeof getSql>>;

export type CheckoutResult =
  | { destination: "billing" }
  | { destination: "stripe"; href: string };

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) return value;
  return null;
}

function monthStartIso() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

function stripeKey() {
  return process.env.STRIPE_SECRET_KEY?.trim() || "";
}

function priceId(interval: "month" | "year") {
  const key = interval === "year" ? "STRIPE_PRICE_PLUS_YEAR" : "STRIPE_PRICE_PLUS_MONTH";
  return process.env[key]?.trim() || "";
}

async function billingMode(): Promise<MembershipView["billingMode"]> {
  if (stripeKey() && priceId("month") && priceId("year")) return "stripe";
  const { isWorkspacePreview } = await import("@/lib/env.server");
  return isWorkspacePreview() ? "preview" : "unconfigured";
}

async function countSince(sql: Sql, userId: string, since: string) {
  const rows = await sql<{ n: number }>`
    select count(*) as n from checkins
    where user_id = ${userId} and created_at >= ${since}
  `;
  return Number(rows[0]?.n ?? 0);
}

async function countAll(sql: Sql, userId: string) {
  const rows = await sql<{ n: number }>`select count(*) as n from checkins where user_id = ${userId}`;
  return Number(rows[0]?.n ?? 0);
}

function viewFrom(row: MembershipRow | undefined, used: number, olderHidden: number, mode: MembershipView["billingMode"]): MembershipView {
  const renewsAt = iso(row?.current_period_end);
  const ended = renewsAt ? new Date(renewsAt).getTime() < Date.now() : false;
  const status = row?.status === "active" || row?.status === "past_due" || row?.status === "canceled" ? row.status : "free";
  const interval = row?.billing_interval === "month" || row?.billing_interval === "year" ? row.billing_interval : null;
  const plus = row?.plan === "plus" && !ended && (status === "active" || row?.status === "trialing");
  return {
    plan: plus ? "plus" : "free",
    status: plus ? "active" : ended ? "canceled" : status === "past_due" ? "past_due" : plus ? "active" : status === "canceled" ? "canceled" : "free",
    interval: plus ? interval : null,
    renewsAt: plus || status === "past_due" ? renewsAt : null,
    cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end) && !ended,
    plus,
    checkinsUsed: used,
    checkinsLimit: plus ? null : FREE_MONTHLY_CHECKINS,
    olderHidden,
    billingMode: mode,
  };
}

export async function readMembership(userId: string): Promise<MembershipView> {
  const sql = await getSql();
  const mode = await billingMode();
  const rows = await sql<MembershipRow>`
    select user_id, plan, status, billing_interval, stripe_customer_id, stripe_subscription_id,
      current_period_end, cancel_at_period_end
    from memberships
    where user_id = ${userId}
  `;
  const used = await countSince(sql, userId, monthStartIso());
  const total = await countAll(sql, userId);
  const member = viewFrom(rows[0], used, 0, mode);
  if (member.plus) return { ...member, olderHidden: Math.max(0, total - 60) };
  const visible = await countSince(sql, userId, new Date(Date.now() - 7 * 86400000).toISOString());
  return { ...member, olderHidden: Math.max(0, total - visible) };
}

async function upsertMembership(
  userId: string,
  fields: {
    plan: string;
    status: string;
    interval: string | null;
    customerId: string | null;
    subscriptionId: string | null;
    periodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  },
) {
  const sql = await getSql();
  await sql`
    insert into memberships (
      user_id, plan, status, billing_interval, stripe_customer_id, stripe_subscription_id,
      current_period_end, cancel_at_period_end, updated_at
    ) values (
      ${userId},
      ${fields.plan},
      ${fields.status},
      ${fields.interval},
      ${fields.customerId},
      ${fields.subscriptionId},
      ${fields.periodEnd},
      ${fields.cancelAtPeriodEnd},
      now()
    )
    on conflict (user_id) do update set
      plan = excluded.plan,
      status = excluded.status,
      billing_interval = excluded.billing_interval,
      stripe_customer_id = coalesce(excluded.stripe_customer_id, memberships.stripe_customer_id),
      stripe_subscription_id = coalesce(excluded.stripe_subscription_id, memberships.stripe_subscription_id),
      current_period_end = excluded.current_period_end,
      cancel_at_period_end = excluded.cancel_at_period_end,
      updated_at = now()
  `;
}

async function stripeCall(method: "GET" | "POST", path: string, params?: Record<string, string>) {
  const key = stripeKey();
  if (!key) throw new Error("Subscriptions aren't open yet.");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" && params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message || "Billing didn't go through. Try again.");
  return json as Record<string, unknown>;
}

async function appOrigin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  const request = getRequest();
  if (!request) return "";
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return "";
  return `${proto}://${host}`;
}

function customerId(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") return value.id;
  return null;
}

async function applySubscription(userId: string, subscription: Record<string, unknown>, customer: string | null) {
  const status = typeof subscription.status === "string" ? subscription.status : "canceled";
  const active = status === "active" || status === "trialing";
  const pastDue = status === "past_due";
  const item = (subscription.items as { data?: { current_period_end?: number; price?: { recurring?: { interval?: string } } }[] } | undefined)?.data?.[0];
  const endUnix = typeof subscription.current_period_end === "number" ? subscription.current_period_end : item?.current_period_end;
  const end = typeof endUnix === "number" ? new Date(endUnix * 1000).toISOString() : null;
  const interval = item?.price?.recurring?.interval === "year" ? "year" : item?.price?.recurring?.interval === "month" ? "month" : null;
  await upsertMembership(userId, {
    plan: active || pastDue ? "plus" : "free",
    status: active ? "active" : pastDue ? "past_due" : "canceled",
    interval,
    customerId: customer,
    subscriptionId: typeof subscription.id === "string" ? subscription.id : null,
    periodEnd: end,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
  });
}

async function userIdForCustomer(customer: string | null, subscriptionId: string | null, hinted?: string | null) {
  if (hinted) return hinted;
  const sql = await getSql();
  if (customer) {
    const rows = await sql<{ user_id: string }>`
      select user_id from memberships where stripe_customer_id = ${customer} limit 1
    `;
    if (rows[0]?.user_id) return rows[0].user_id;
  }
  if (subscriptionId) {
    const rows = await sql<{ user_id: string }>`
      select user_id from memberships where stripe_subscription_id = ${subscriptionId} limit 1
    `;
    if (rows[0]?.user_id) return rows[0].user_id;
  }
  return null;
}

export async function handleStripeWebhook(raw: string, signature: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return new Response("Billing webhook is not configured.", { status: 503 });
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const parts = signature.split(",").map((part) => part.split("="));
  const timestamp = parts.find((part) => part[0] === "t")?.[1];
  const signatures = parts.filter((part) => part[0] === "v1").map((part) => part[1] ?? "");
  if (!timestamp || signatures.length === 0) return new Response("Invalid signature.", { status: 400 });
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return new Response("Stale signature.", { status: 400 });
  const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  const expectedBuf = Buffer.from(expected);
  const valid = signatures.some((sig) => {
    const buf = Buffer.from(sig);
    return buf.length === expectedBuf.length && timingSafeEqual(buf, expectedBuf);
  });
  if (!valid) return new Response("Invalid signature.", { status: 400 });

  let event: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(raw) as typeof event;
  } catch {
    return new Response("Invalid payload.", { status: 400 });
  }
  if (!event.id || !event.type || !event.data?.object) return new Response("Ignored.", { status: 200 });
  const sql = await getSql();
  const seen = await sql<{ id: string }>`select id from billing_events where id = ${event.id}`;
  if (seen[0]) return new Response("OK", { status: 200 });

  const object = event.data.object;
  if (event.type === "checkout.session.completed") {
    const userId = await userIdForCustomer(
      customerId(object.customer),
      typeof object.subscription === "string" ? object.subscription : null,
      typeof object.client_reference_id === "string" ? object.client_reference_id : null,
    );
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : null;
    if (userId && subscriptionId) {
      const subscription = await stripeCall("GET", `subscriptions/${subscriptionId}`);
      await applySubscription(userId, subscription, customerId(object.customer));
    }
  } else if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted" ||
    event.type === "customer.subscription.created"
  ) {
    const meta = object.metadata as { userId?: string } | undefined;
    const userId = await userIdForCustomer(customerId(object.customer), typeof object.id === "string" ? object.id : null, meta?.userId ?? null);
    if (userId) await applySubscription(userId, object, customerId(object.customer));
  } else if (event.type === "invoice.payment_failed") {
    const userId = await userIdForCustomer(customerId(object.customer), null, null);
    if (userId) {
      const current = await sql<MembershipRow>`
        select user_id, plan, status, billing_interval, stripe_customer_id, stripe_subscription_id,
          current_period_end, cancel_at_period_end
        from memberships where user_id = ${userId}
      `;
      const row = current[0];
      if (row) {
        await upsertMembership(userId, {
          plan: "plus",
          status: "past_due",
          interval: row.billing_interval,
          customerId: row.stripe_customer_id,
          subscriptionId: row.stripe_subscription_id,
          periodEnd: iso(row.current_period_end),
          cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
        });
      }
    }
  }

  await sql`insert into billing_events (id) values (${event.id}) on conflict (id) do nothing`;
  return new Response("OK", { status: 200 });
}

export const getBilling = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => readMembership(context.userId));

export const startCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const parsed = intervalSchema.safeParse(input);
    if (!parsed.success) throw new Error("Pick monthly or yearly.");
    return parsed.data;
  })
  .handler(async ({ context, data }): Promise<CheckoutResult> => {
    const mode = await billingMode();
    const current = await readMembership(context.userId);
    if (mode === "unconfigured") throw new Error("Subscriptions aren't open yet.");

    if (mode === "preview") {
      if (current.plus && current.interval === data.interval) return { destination: "billing" };
      const days = data.interval === "year" ? 365 : 30;
      await upsertMembership(context.userId, {
        plan: "plus",
        status: "active",
        interval: data.interval,
        customerId: null,
        subscriptionId: null,
        periodEnd: new Date(Date.now() + days * 86400000).toISOString(),
        cancelAtPeriodEnd: false,
      });
      return { destination: "billing" };
    }

    if (current.plus && current.billingMode === "stripe") {
      const href = await portalHref(context.userId);
      return { destination: "stripe", href };
    }

    const price = priceId(data.interval);
    if (!price) throw new Error("That plan isn't available yet.");
    const origin = await appOrigin();
    if (!origin) throw new Error("Billing didn't go through. Try again.");
    const sql = await getSql();
    const rows = await sql<{ stripe_customer_id: string | null }>`
      select stripe_customer_id from memberships where user_id = ${context.userId}
    `;
    const existingCustomer = rows[0]?.stripe_customer_id ?? "";
    const params: Record<string, string> = {
      mode: "subscription",
      "line_items[0][price]": price,
      "line_items[0][quantity]": "1",
      success_url: `${origin}/billing?status=started`,
      cancel_url: `${origin}/pricing?status=back`,
      client_reference_id: context.userId,
      "metadata[userId]": context.userId,
      "subscription_data[metadata][userId]": context.userId,
      allow_promotion_codes: "true",
    };
    if (existingCustomer) params.customer = existingCustomer;
    const session = await stripeCall("POST", "checkout/sessions", params);
    const href = typeof session.url === "string" ? session.url : "";
    if (!href.startsWith("https://")) throw new Error("Billing didn't go through. Try again.");
    return { destination: "stripe", href };
  });

async function portalHref(userId: string) {
  const sql = await getSql();
  const rows = await sql<{ stripe_customer_id: string | null }>`
    select stripe_customer_id from memberships where user_id = ${userId}
  `;
  const customer = rows[0]?.stripe_customer_id;
  if (!customer) throw new Error("No payment method on this account yet.");
  const origin = await appOrigin();
  const portal = await stripeCall("POST", "billing_portal/sessions", {
    customer,
    return_url: `${origin}/billing`,
  });
  const href = typeof portal.url === "string" ? portal.url : "";
  if (!href.startsWith("https://")) throw new Error("Billing didn't go through. Try again.");
  return href;
}

export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<CheckoutResult> => {
    const href = await portalHref(context.userId);
    return { destination: "stripe", href };
  });

export const setRenewal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const parsed = renewalSchema.safeParse(input);
    if (!parsed.success) throw new Error("Couldn't update renewal.");
    return parsed.data;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const rows = await sql<MembershipRow>`
      select user_id, plan, status, billing_interval, stripe_customer_id, stripe_subscription_id,
        current_period_end, cancel_at_period_end
      from memberships where user_id = ${context.userId}
    `;
    const row = rows[0];
    if (!row || row.plan !== "plus") throw new Error("Plus isn't active on this account.");
    if (row.stripe_subscription_id && stripeKey()) {
      await stripeCall("POST", `subscriptions/${row.stripe_subscription_id}`, {
        cancel_at_period_end: data.cancel ? "true" : "false",
      });
    }
    await upsertMembership(context.userId, {
      plan: row.plan,
      status: row.status === "past_due" ? "past_due" : "active",
      interval: row.billing_interval,
      customerId: row.stripe_customer_id,
      subscriptionId: row.stripe_subscription_id,
      periodEnd: iso(row.current_period_end),
      cancelAtPeriodEnd: data.cancel,
    });
    return readMembership(context.userId);
  });
