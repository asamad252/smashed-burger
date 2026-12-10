"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut, RefreshCw, Search, Store, Check } from "lucide-react";
import { supabase } from "@/lib/supabase";

const flow = ["pending","confirmed","preparing","ready","out_for_delivery","delivered"];
const actions = ["Confirm order","Start preparing","Mark ready","Dispatch order","Mark delivered"];
const methods: Record<string,string> = { cod:"Cash on delivery", bank_transfer:"Bank transfer", card:"Card" };
const label = (s:string) => s.replaceAll("_"," ");
const money = (n:number) => "Rs. " + Number(n).toLocaleString("en-PK");
const date = (s:string) => new Date(s).toLocaleString("en-GB", {
  timeZone:"Asia/Karachi", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"
});
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-[#8b2626] px-5 py-3 font-bold text-white hover:bg-[#641717] disabled:opacity-50";
const secondary = "rounded-full border border-current px-4 py-2 font-bold text-[#8b2626] hover:bg-[#fff2c4]";
function queryOrders(start:number) {
  return supabase.from("orders").select(`
    id,order_number,order_status,payment_status,payment_method,total,delivery_fee,created_at,updated_at,
    customer_name,customer_phone,address_line_1,address_line_2,area,city,delivery_instructions,notes,
    payments(transaction_reference),
    order_items(id,item_name,quantity,unit_price,special_instructions,order_item_ingredients(ingredient_name,quantity)),
    order_status_history(id,order_status,payment_status,recorded_at)
  `).order("created_at",{ascending:false}).order("id").range(start,start+99);
}
type Orders = NonNullable<Awaited<ReturnType<typeof queryOrders>>["data"]>;
type Ticket = Orders[number];
const open = (o:Ticket) => !["delivered","cancelled"].includes(o.order_status);
const due = (o:Ticket) => o.order_status !== "cancelled" && ["pending","awaiting_verification"].includes(o.payment_status);
const filters: Record<string,(o:Ticket)=>boolean> = {
  Active:open, Unpaid:due, Completed:o=>o.order_status==="delivered", Cancelled:o=>o.order_status==="cancelled", All:()=>true
};

export default function Admin() {
  const [signOutError,setSignOutError] = useState(false);
  const [id,setId] = useState<string|null>();
  useEffect(()=>{
    const {data} = supabase.auth.onAuthStateChange((_,session)=>setId(session?.user.id ?? null));
    return ()=>data.subscription.unsubscribe();
  },[]);
  return <div className="min-h-screen bg-[#f8f5ed] text-[#35201c] [&_button]:cursor-pointer">
    <header className="bg-[#801e20] text-[#fff2ad]">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="flex items-center gap-2 font-black tracking-tight"><Store/> SMASHED BURGER</span>
        {id ? <button className="flex items-center gap-2 text-sm font-bold" onClick={async () => {
          const {error} = await supabase.auth.signOut({scope:"local"});
          if (error) setSignOutError(true);
          else window.location.replace("/auth");
        }}><LogOut size={16}/> Sign out</button> : <Link href="/">Home</Link>}
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-5 py-8">
      {signOutError && <p role="alert">Sign out failed. Please try again.</p>}
      {id === undefined ? "Checking access…" : !id ? <Link href="/auth" className={primary}>Sign in as admin</Link> : <Board key={id} id={id}/>}
    </main>
  </div>;
}

function Board({id}:{id:string}) {
  const [orders,setOrders] = useState<Orders>();
  const [filter,setFilter] = useState("Active");
  const [search,setSearch] = useState("");
  const [selected,setSelected] = useState("");
  const [version,refresh] = useState(0);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  useEffect(()=>{
    let active = true;
    async function load(){
      const profile = await supabase.from("profiles").select("role").eq("id",id).maybeSingle();
      if (!active) return;
      if(profile.error) throw profile.error;
      if(profile.data?.role !== "admin"){
        setOrders(undefined);
        setError("This page requires an administrator account.");
        return;
      }
      const rows:Orders = [];
      while(active){
        const {data,error} = await queryOrders(rows.length);
        if(error) throw error;
        rows.push(...data);
        if(data.length<100) break;
      }
      if(active){ setOrders(rows); setError(""); }
    }
    load().catch(()=>{if(active){setOrders(undefined);setError("Could not load orders. Please refresh.");}})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[id,version]);

  async function update(order:Ticket,action:string){
    const number = "#" + order.order_number;
    if(action==="cancelled" && !window.confirm("Cancel order "+number+"? This cannot be undone and does not issue a refund.")) return;
    if(action==="paid" && !window.confirm("Have you independently verified receipt of "+money(order.total)+" for "+number+"? This only records payment.")) return;
    setBusy(true);
    setMessage("");
    try {
      const {error} = await supabase.rpc("manage_order",{order_key:order.id,expected_time:order.updated_at,action});
      setMessage(error ? error.message : "Order "+number+" · "+(action==="paid"?"Payment recorded":label(action)));
    } catch { setMessage("Connection interrupted. Check the current status before retrying."); }
    refresh(v=>v+1);
  }
  const term = search.trim().toLowerCase().replace(/^#/,"");
  const list = orders?.filter(o=>filters[filter](o) && [o.customer_name,o.customer_phone,o.order_number].join(" ").toLowerCase().includes(term)) ?? [];
  const current = list.find(o=>o.id===selected) ?? list[0];
  return <>
    <div className="mb-6 flex items-center justify-between gap-2">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Order desk</h1>
      <button className={secondary+" flex items-center gap-2 text-sm"} disabled={busy} onClick={()=>{setBusy(true);setMessage("");refresh(v=>v+1);}}><RefreshCw size={15} className={busy?"animate-spin":""}/> Refresh</button>
    </div>
    {error ? <p role="alert">{error} <Link href="/account" className="underline">My account</Link></p> : !orders ? <p>Loading orders…</p> : <>
      <div className="mb-5 flex flex-wrap gap-2">
        {Object.entries(filters).map(([key,test])=><button key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setSelected("");}} className={"rounded-full px-4 py-2 text-sm font-bold "+(filter===key?"bg-[#35201c] text-white":"bg-white hover:bg-[#f1e5a1]")}>{key} · {orders.filter(test).length}</button>)}
      </div>
      <p role="status" className="mb-3 font-bold text-[#8b2626]">{busy?"Updating…":message}</p>
      <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
        <aside className="overflow-hidden rounded-2xl border border-black/10 bg-white">
          <label className="flex items-center gap-2 border-b border-black/10 p-4"><Search size={18}/><input type="search" aria-label="Search orders" className="min-w-0 flex-1" placeholder="Order #, name or phone" value={search} onChange={e=>setSearch(e.target.value)}/></label>
          <div className="max-h-56 divide-y divide-black/10 overflow-y-auto lg:max-h-[65vh]">
            {list.map(o=><button key={o.id} aria-pressed={current.id===o.id} onClick={()=>setSelected(o.id)} className={"block w-full border-l-4 p-4 text-left "+(current.id===o.id?"border-[#8b2626] bg-[#fff4be]":"border-transparent hover:bg-[#fffbea]")}>
              <span className="flex justify-between font-black"><span>#{o.order_number}</span>{money(o.total)}</span>
              <span className="mt-1 block truncate">{o.customer_name}</span>
              <span className="mt-2 flex justify-between text-sm capitalize text-[#805044]">{label(o.order_status)} <span>{date(o.created_at)}</span></span>
            </button>)}
            {!list.length && <p className="p-5">No matching orders.</p>}
          </div>
        </aside>
        {current && <Details order={current} busy={busy} update={update}/>}
      </div>
    </>}
  </>;
}

function Details({order:o,busy,update}:{order:Ticket;busy:boolean;update:(o:Ticket,action:string)=>void}) {
  const step = flow.indexOf(o.order_status);
  return <article className="min-w-0 space-y-6 rounded-2xl border border-black/10 bg-white p-5 wrap-anywhere sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-2xl font-black">Order #{o.order_number}</h2><p className="text-sm text-[#805044]">{date(o.created_at)} PKT</p></div>
      <span className="rounded-full bg-[#f1e5a1] px-4 py-2 text-sm font-bold capitalize">{label(o.order_status)}</span>
    </div>
    {step>=0 && <ol className="grid grid-cols-6 gap-1" aria-label="Order progress">
      {flow.map((s,i)=><li key={s} aria-current={i===step?"step":undefined} className={"border-t-4 pt-2 text-center text-xs capitalize "+(i<=step?"border-[#8b2626] font-bold":"border-stone-200 text-stone-500")}>{label(s)}</li>)}
    </ol>}
    {open(o) && <div className="flex flex-wrap items-center justify-between gap-3">
      <button disabled={busy} className={primary} onClick={()=>update(o,flow[step+1])}><Check size={18}/>{actions[step]}</button>
      <button disabled={busy} className="text-sm font-bold text-[#8b2626] underline" onClick={()=>update(o,"cancelled")}>Cancel order</button>
    </div>}
    <section className="rounded-xl bg-[#f8f5ed] p-4">
      <h3 className="font-black">{o.customer_name}</h3>
      <a className="underline" href={"tel:"+o.customer_phone}>{o.customer_phone}</a>
      <p>{[o.address_line_1,o.address_line_2,o.area,o.city].filter(Boolean).join(", ")}</p>
      {o.delivery_instructions && <p className="mt-2 italic">{o.delivery_instructions}</p>}
    </section>
    <ul className="divide-y divide-black/10">
      {o.order_items.map(item=><li key={item.id} className="py-3">
        <div className="flex justify-between gap-3 font-bold"><span>{item.quantity} × {item.item_name}</span><span className="shrink-0">{money(item.unit_price*item.quantity)}</span></div>
        <p className="text-sm">{item.order_item_ingredients.map(i=>(i.quantity>1?i.quantity+" × ":"")+i.ingredient_name).join(", ")}</p>
        {item.special_instructions && <p>{item.special_instructions}</p>}
      </li>)}
      {Number(o.delivery_fee)>0 && <li className="flex justify-between py-2">Delivery <span>{money(o.delivery_fee)}</span></li>}
      <li className="flex justify-between pt-3 text-xl font-black">Total <span>{money(o.total)}</span></li>
    </ul>
    <section className="space-y-2 rounded-xl border border-black/10 p-4">
      <h3 className="font-bold">{methods[o.payment_method]} · <span className="capitalize">{label(o.payment_status)}</span></h3>
      {o.payments.map(p=>p.transaction_reference && <p key={p.transaction_reference}>Reference · {p.transaction_reference}</p>)}
      {o.notes && <p className="text-sm">{o.notes}</p>}
      {due(o) && <button disabled={busy} className={secondary} onClick={()=>update(o,"paid")}>Confirm payment received</button>}
      {o.order_status==="cancelled" && o.payment_status==="paid" && <p>Check the refund separately. Cancellation does not return funds.</p>}
    </section>
    <section>
      <h3 className="mb-3 font-black">Status history</h3>
      <ol className="space-y-2 text-sm">
        {[...o.order_status_history].sort((a,b)=>b.id-a.id).map(h=><li key={h.id} className="flex flex-wrap justify-between gap-2">
          <span className="capitalize">{label(h.order_status)} · {label(h.payment_status)}</span>
          <time className="text-stone-600">{date(h.recorded_at)} PKT</time>
        </li>)}
      </ol>
    </section>
  </article>;
}
