"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import StoreHeader from "../../components/StoreHeader";
import { API_URL } from "../../lib/store";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<"EMAIL" | "WHATSAPP">("EMAIL");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [codeRequested, setCodeRequested] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, channel }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível solicitar um código.");
      setCodeRequested(true);
      setMessage(result.message);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Não foi possível solicitar um código.");
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("As senhas não são iguais.");
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, channel, code, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível atualizar a senha.");
      setMessage(result.message);
      setCodeRequested(false);
      setCode("");
      setPassword("");
      setConfirmation("");
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Não foi possível atualizar a senha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f4f0]">
      <StoreHeader />
      <main className="mx-auto max-w-md px-4 py-14">
        <section className="rounded-[28px] border border-[#eadbb1] bg-white p-7 shadow-sm sm:p-10">
          <p className="text-center text-xs font-bold uppercase tracking-[0.2em] text-[#8d6f1d]">Recuperação segura</p>
          <h1 className="mt-3 text-center text-3xl font-semibold">Esqueci minha senha</h1>
          <p className="mt-2 text-center text-sm text-[#6a5555]">Solicite um código pelo e-mail ou pelo WhatsApp já verificado na sua conta.</p>
          {message && <p role="status" className="mt-5 rounded-xl bg-[#edf6e9] px-4 py-3 text-sm text-[#355b31]">{message}</p>}
          {error && <p role="alert" className="mt-5 rounded-xl bg-[#f9e1dc] px-4 py-3 text-sm text-[#8b3830]">{error}</p>}
          {!codeRequested ? (
            <form onSubmit={requestCode} className="mt-7 space-y-4">
              <label className="block text-sm font-semibold">E-mail da conta
                <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-2xl border border-[#eadbb1] px-4 py-3" />
              </label>
              <label className="block text-sm font-semibold">Enviar o código por
                <select value={channel} onChange={(event) => setChannel(event.target.value as "EMAIL" | "WHATSAPP")} className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-white px-4 py-3">
                  <option value="EMAIL">E-mail</option>
                  <option value="WHATSAPP">WhatsApp verificado</option>
                </select>
              </label>
              <button disabled={loading} className="w-full rounded-2xl bg-[#2d1d1e] px-5 py-3.5 font-bold text-white disabled:opacity-60">{loading ? "Enviando..." : "Enviar código"}</button>
            </form>
          ) : (
            <form onSubmit={resetPassword} className="mt-7 space-y-4">
              <label className="block text-sm font-semibold">Código de 6 dígitos
                <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-2 w-full rounded-2xl border border-[#eadbb1] px-4 py-3 tracking-[0.3em]" />
              </label>
              <label className="block text-sm font-semibold">Nova senha
                <input required minLength={6} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-2xl border border-[#eadbb1] px-4 py-3" />
              </label>
              <label className="block text-sm font-semibold">Confirme a nova senha
                <input required minLength={6} type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-2 w-full rounded-2xl border border-[#eadbb1] px-4 py-3" />
              </label>
              <button disabled={loading} className="w-full rounded-2xl bg-[#2d1d1e] px-5 py-3.5 font-bold text-white disabled:opacity-60">{loading ? "Atualizando..." : "Atualizar senha"}</button>
              <button type="button" onClick={() => { setCodeRequested(false); setMessage(""); setError(""); }} className="w-full py-2 text-sm font-semibold text-[#8d6f1d]">Solicitar outro código</button>
            </form>
          )}
          <p className="mt-6 text-center text-sm text-[#6a5555]">Lembrou da senha? <Link href="/login" className="font-bold text-[#8d6f1d]">Voltar ao login</Link></p>
        </section>
      </main>
    </div>
  );
}
