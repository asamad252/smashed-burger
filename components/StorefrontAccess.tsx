"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function StorefrontAccess({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<"checking" | "store" | "admin" | "error">("checking");

  useEffect(() => {
    let revision = 0;
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const current = ++revision;
      if (!session) {
        setAccess("store");
        return;
      }
      // Wait until the authentication callback releases the session lock.
      queueMicrotask(async () => {
        if (current !== revision) return;
        const { data: profile, error } = await supabase.from("profiles")
          .select("role").eq("id", session.user.id).single();
        if (current !== revision) return;
        setAccess(error ? "error" : profile.role === "admin" ? "admin" : "store");
      });
    });
    return () => {
      revision++;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (access === "admin" && path !== "/admin") router.replace("/admin");
  }, [access, path, router]);

  const publicPage = ["/", "/about", "/auth"].includes(path);
  if (path === "/admin" || access === "store" || (publicPage && access === "checking")) return children;
  return <main className="grid min-h-screen place-items-center bg-[#f8f5ed] text-[#801e20]">
    {access === "error" ? <div role="alert">Could not verify your account.{" "}
      <button className="underline" onClick={() => location.reload()}>Retry</button>{" · "}
      <button className="underline" onClick={() => supabase.auth.signOut({scope:"local"})}>Sign out</button>
    </div> : <p role="status">{access === "admin" ? "Opening order desk…" : "Loading Smashed Burger…"}</p>}
  </main>;
}
