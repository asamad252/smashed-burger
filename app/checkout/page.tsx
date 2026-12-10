import Link from "next/link";
import Navbar from "@/components/navbar/Navbar";
import Footer from "@/components/footer/Footer";
import PaymentForm from "./payment-form";

export const metadata = { title: "Checkout | Smashed" };

export default function CheckoutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F1E5A1] text-[#8B2626]">
      <Navbar />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10 sm:py-14">
        <Link href="/cart" className="font-bold underline underline-offset-4">Back to cart</Link>
        <h1 className="my-6 text-5xl font-black tracking-tight">Checkout</h1>
        <PaymentForm />
      </main>
      <Footer />
    </div>
  );
}
