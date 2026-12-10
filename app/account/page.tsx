"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import Navbar from "@/components/navbar/Navbar";
import Footer from "@/components/footer/Footer";
import { supabase } from "@/lib/supabase";

function fetchOrders(userId: string) {
  return supabase.from("orders")
    .select("id, order_number, created_at, total, order_status, payment_method, payment_status, order_items(id, item_name, quantity, unit_price, order_item_ingredients(id, ingredient_name, quantity))")
    .eq("customer_id", userId)
    .order("created_at", { ascending: false });
}

type Orders = NonNullable<Awaited<ReturnType<typeof fetchOrders>>["data"]>;
const paymentNames: Record<string, string> = {
  cod: "Cash on delivery (COD)", card: "Card", bank_transfer: "Account transfer",
};
const money = (amount: number) => "Rs. " + Number(amount).toLocaleString("en-PK");

function OrderHistory({ user }: { user: User }) {
  const [orders, setOrders] = useState<Orders | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error } = await fetchOrders(user.id);
      if (!active) return;
      setFailed(Boolean(error));
      setOrders(data);
    }
    void load();
    return () => { active = false; };
  }, [user.id, attempt]);

  useEffect(() => {
    if (orders) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [orders]);

  return <>
    <p className="mt-2">{user.email}</p>
    <h2 className="mt-8 mb-4 text-3xl font-black">My orders</h2>
    {failed ? <p role="alert">Your orders could not load. <button className="underline" onClick={() => setAttempt(attempt + 1)}>Try again</button></p>
      : !orders ? <p role="status">Loading orders…</p>
      : orders.length === 0 ? <p>You haven’t placed an order yet. <Link href="/menu" className="font-bold underline">Browse the menu</Link></p>
      : orders.map(order => (
        <article key={order.id} id={'order-' + order.id} className="mb-5 scroll-mt-24 rounded-3xl border border-[#8B2626]/20 bg-[#fff8dc] p-6 target:ring-2">
          <h3 className="text-xl font-black">Order #{order.order_number}</h3>
          <p className="text-sm">{new Date(order.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} PKT</p>
          <p className="mt-3 capitalize">Order status · {order.order_status.replaceAll("_", " ")}</p>
          <p>{paymentNames[order.payment_method] ?? order.payment_method} · <span className="capitalize">{order.payment_method === "cod" && order.payment_status === "pending" ? "Due on delivery" : order.payment_status.replaceAll("_", " ")}</span></p>
          <ul className="my-4 divide-y divide-[#8B2626]/20 border-y border-[#8B2626]/20">
            {order.order_items.map(item => <li key={item.id} className="py-2">
              <div className="flex justify-between gap-3"><span>{item.quantity} × {item.item_name}</span><span>{money(item.unit_price * item.quantity)}</span></div>
              {item.order_item_ingredients.length > 0 && <p className="text-sm">{item.order_item_ingredients.map(i => i.quantity > 1 ? i.quantity + " × " + i.ingredient_name : i.ingredient_name).join(", ")}</p>}
            </li>)}
          </ul>
          <p className="font-black">Order total · {money(order.total)}</p>
        </article>
      ))}
  </>;
}

export default function AccountPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return <div className="flex min-h-screen flex-col bg-[#F1E5A1] text-[#8B2626]">
    <Navbar />
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10">
      <h1 className="text-5xl font-black tracking-tight">My account</h1>
      {user === undefined ? <p role="status">Loading account…</p> : user ? <OrderHistory key={user.id} user={user} />
        : <Link href="/auth" className="mt-5 inline-block font-bold underline">Sign in to view your orders</Link>}
    </main>
    <Footer />
  </div>;
}
