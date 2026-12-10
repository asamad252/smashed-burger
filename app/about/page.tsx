import { supabase } from "@/lib/supabase";
import Link from "next/link";
import Navbar from "@/components/navbar/Navbar";
import Footer from "@/components/footer/Footer";

export const metadata = { title: "About Smashed" };

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const { data } = await supabase.from("restaurant_info")
    .select("founded_year, branch_count").eq("id", true).single();
  return (
    <div className="flex min-h-screen flex-col bg-[#F1E5A1] text-[#8B2626]">
      <Navbar />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center px-6 py-20">
        <h1 className="text-5xl font-black tracking-tight sm:text-6xl">About Smashed</h1>
        <p className="my-6 max-w-lg text-xl leading-relaxed">
          We opened our doors in {data?.founded_year ?? 2012}. Today we serve burgers at {data?.branch_count ?? 7} branches.
          Pick a favorite from our menu or build your own burger.
        </p>
        <Link className="rounded-full bg-[#8B2626] px-6 py-3 font-bold text-[#F1E5A1]" href="/menu">
          Explore the menu
        </Link>
      </main>
      <Footer />
    </div>
  );
}
