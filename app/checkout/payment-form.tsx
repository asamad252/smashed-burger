"use client";

import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useEffect, useRef, useState, type FormEvent } from "react";

const methods = {
  cash: "Cash on delivery",
  card: "Pay by card",
  transfer: "Account transfer",
};

type Method = keyof typeof methods;

const fieldStyle = "mt-1 block w-full rounded-xl border border-[#8B2626]/40 bg-white px-4 py-3 font-normal text-[#481a1a]";

export default function PaymentForm() {
  const [method, setMethod] = useState<Method>("cash");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const submitting = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (orderId && method === "card") dialog.current?.showModal();
  }, [orderId, method]);

  const requestId = useRef<string | null>(null);
  const [error, setError] = useState("");

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || orderId) return;
    const form = event.currentTarget;
    if (method === "card") {
      const expiry = form.elements.namedItem("expiry") as HTMLInputElement;
      const [month, year] = expiry.value.split("/").map(Number);
      if (new Date(2000 + year, month, 1) <= new Date()) {
        expiry.setCustomValidity("Enter a card expiry date in the current month or later.");
        expiry.reportValidity();
        return;
      }
    }

    submitting.current = true;
    setProcessing(true);
    setError("");
    const fields = new FormData(form);
    requestId.current ??= crypto.randomUUID();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please sign in before checking out.");
      const { data: savedId, error: saveError } = await supabase.rpc("place_checkout_order", {
        request_id: requestId.current,
        method: { cash: "cod", transfer: "bank_transfer", card: "card" }[method],
        contact_name: fields.get("contactName"),
        contact_phone: fields.get("phone"),
        delivery_address: fields.get("address"),
        transfer_reference: method === "transfer" ? fields.get("reference") : null,
      });
      if (saveError) throw new Error(saveError.message);
      if (!savedId) throw new Error("Could not confirm your order. Please try again.");
      setOrderId(savedId);
      window.dispatchEvent(new CustomEvent("smashed-cart-updated", { detail: { count: 0 } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your order. Please try again.");
    } finally {
      submitting.current = false;
      setProcessing(false);
    }
  }

  if (orderId) {
    const confirmation = (
      <section className="rounded-3xl bg-[#fff8dc] p-8">
        <div role="status">
          <h2 className="text-3xl font-black">Your order has been placed</h2>
          <p className="mt-3 font-bold">{method === "cash" ? "Cash on delivery (COD)" : methods[method]}</p>
          <p className="mt-1">{method === "cash" ? "Pay in cash when your order arrives." : method === "card" ? "Payment successful. Your demo payment is complete." : "Your transfer is awaiting verification."}</p>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-5 font-bold">
          <Link href={`/account#order-${orderId}`} className="rounded-full bg-[#8B2626] px-6 py-3 text-[#F1E5A1]">View order</Link>
          <Link href="/" className="underline">Go to home page</Link>
        </div>
      </section>
    );
    if (method === "card") {
      return <dialog ref={dialog} aria-label="Payment successful" onCancel={e => e.preventDefault()} className="fixed inset-0 m-auto w-[min(90vw,30rem)] rounded-3xl text-[#8B2626] backdrop:bg-black/55">{confirmation}</dialog>;
    }
    return confirmation;
  }

  return (
    <form onSubmit={submitPayment} className="rounded-3xl border border-[#8B2626]/20 bg-[#fff8dc] p-5 sm:p-8">
      <fieldset disabled={processing} className="mb-6 grid gap-3">
        <legend className="mb-2 text-2xl font-black">Delivery details</legend>
        <label>Name<input required name="contactName" autoComplete="name" className={fieldStyle} /></label>
        <label>Phone number<input required name="phone" type="tel" autoComplete="tel" className={fieldStyle} /></label>
        <label>Delivery address<input required name="address" autoComplete="street-address" className={fieldStyle} /></label>
      </fieldset>
      <fieldset disabled={processing}>
        <legend className="mb-1 text-2xl font-black">Payment method</legend>
        <p className="mb-5 text-sm">Card payments are simulated. Use sample card details only.</p>
        {(Object.keys(methods) as Method[]).map((key) => (
          <label key={key} className="mb-2 flex cursor-pointer items-center gap-3 rounded-xl border border-[#8B2626]/25 p-4 font-bold has-checked:border-[#8B2626] has-checked:bg-[#F1E5A1]/50">
            <input type="radio" name="method" checked={method === key} onChange={() => setMethod(key)} className="accent-[#8B2626]" />
            {methods[key]}
          </label>
        ))}
      </fieldset>
      {method === "cash" && <p className="mt-4">Pay in cash when your order arrives.</p>}
      {method === "card" && !processing && (
        <div className="mt-5 grid grid-cols-2 gap-4 font-bold">
          <label className="col-span-2">Card number
            <input required className={fieldStyle} inputMode="numeric" autoComplete="off" placeholder="1234 5678 9012 3456" pattern="(?:[0-9] ?){12,18}[0-9]" title="Enter 13 to 19 digits, with optional spaces." />
          </label>
          <label>Expiry date
            <input required name="expiry" className={fieldStyle} autoComplete="off" placeholder="MM/YY" pattern="(0[1-9]|1[0-2])/[0-9]{2}" title="Enter the month and year as MM/YY." onInput={(e) => e.currentTarget.setCustomValidity("")} />
          </label>
          <label>CVV
            <input required className={fieldStyle} type="password" inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{3,4}" title="Enter the 3 or 4 digit security code." />
          </label>
        </div>
      )}
      {method === "transfer" && (
        <label className="mt-5 block font-bold">Account transaction ID
          <input required className={fieldStyle} autoComplete="off" name="reference" disabled={processing} pattern={".*\\S.*"} placeholder="Reference from your transfer receipt" />
        </label>
      )}
      {error && <p role="alert" className="mt-4 font-bold">{error}</p>}
      <button disabled={processing} className="mt-6 rounded-full bg-[#8B2626] px-6 py-3 font-bold text-[#F1E5A1] disabled:opacity-70" type="submit">
        {processing ? "Processing…" : method === "card" ? "Pay by card" : "Place order"}
      </button>
      <span role="status" className="sr-only">{processing && "Saving your order"}</span>

    </form>
  );
}
