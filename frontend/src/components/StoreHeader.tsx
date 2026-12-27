"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cartCount } from "../lib/store";

export default function StoreHeader() {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [userName, setUserName] = useState("");
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    const updateCart = () => setCount(cartCount());
    const updateUser = () => {
      try {
        const user = JSON.parse(localStorage.getItem("paty_user") ?? "null") as { name?: string } | null;
        const signedIn = Boolean(localStorage.getItem("paty_token") && user?.name);
        setIsSignedIn(signedIn);
        setUserName(signedIn ? user?.name ?? "" : "");
      } catch {
        setIsSignedIn(false);
        setUserName("");
      }
    };
    updateCart();
    updateUser();
    window.addEventListener("cart-updated", updateCart);
    window.addEventListener("auth-updated", updateUser);
    window.addEventListener("storage", updateUser);
    return () => {
      window.removeEventListener("cart-updated", updateCart);
      window.removeEventListener("auth-updated", updateUser);
      window.removeEventListener("storage", updateUser);
    };
  }, []);

  function logout() {
    localStorage.removeItem("paty_token");
    localStorage.removeItem("paty_user");
    window.dispatchEvent(new Event("auth-updated"));
    router.push("/login");
  }

  return (
    <header className="border-b border-[#eadbb1] bg-[#fffdf8]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/logo-paty-flores.svg" alt="Paty Flores" width={48} height={48} className="h-12 w-12 object-contain" />
          <span className="hidden text-sm font-semibold text-[#4c3b3d] sm:block">Flores para celebrar</span>
        </Link>
        <nav className="flex items-center gap-2 text-sm font-semibold text-[#4c3b3d] sm:gap-5">
          <Link href="/produtos" className="hover:text-[#a47a16]">Comprar</Link>
          <Link href={userName ? "/conta" : "/login"} className="hidden hover:text-[#a47a16] sm:block">{userName ? `Olá, ${userName.split(" ")[0]}` : "Entrar"}</Link>
          {isSignedIn && (
            <button
              type="button"
              onClick={logout}
              aria-label="Sair da conta e entrar com outra"
              title="Sair da conta e entrar com outra"
              className="rounded-full border border-[#d9c074] px-3 py-2 text-xs font-bold hover:bg-[#fff8e5]"
            >
              Sair
            </button>
          )}
          <Link href="/carrinho" className="rounded-full bg-[#2d1d1e] px-4 py-2 text-white hover:bg-[#4b2a2d]">Carrinho ({count})</Link>
        </nav>
      </div>
    </header>
  );
}
