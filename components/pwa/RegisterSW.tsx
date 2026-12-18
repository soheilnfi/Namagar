"use client";
import { useEffect } from "react";
// Registered in production; in dev only when alerts need push (enablePush registers it on demand).
export default function RegisterSW() {
  useEffect(() => { if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}
export async function enablePush(): Promise<string | null> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return "مرورگر شما اعلان را پشتیبانی نمی‌کند";
  const perm = await Notification.requestPermission(); if (perm !== "granted") return "اجازه‌ی اعلان داده نشد";
  const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
  const { publicKey } = await fetch("/api/push").then((r) => r.json()); if (!publicKey) return "اعلان روی سرور تنظیم نشده است";
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(publicKey.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const r = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  return r.ok ? null : "ثبت اعلان ناموفق بود";
}
