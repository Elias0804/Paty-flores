"use client";

import Link from "next/link";
import { FormEvent, startTransition, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import StoreHeader from "../../components/StoreHeader";
import { API_URL, cartSubtotal, getCart, price, saveCart, type CartItem } from "../../lib/store";

const paymentOptions: [string, string][] = [["PIX", "Pix"], ["CARD", "Cartão"], ["BOLETO", "Boleto"]];

export default function CheckoutPage() {
  const router = useRouter();
  const quoteVersion = useRef(0);
  const [items, setItems] = useState<CartItem[]>([]);
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [availableMethods, setAvailableMethods] = useState<string[] | null>(null);
  const [deliveryFee, setDeliveryFee] = useState<number | null>(null);
  const [shippingMessage, setShippingMessage] = useState("");
  const [shippingLoading, setShippingLoading] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    number: "",
    neighborhood: "",
    city: "",
    state: "",
    postalCode: "",
    deliveryDate: "",
    paymentMethod: "PIX",
  });

  useEffect(() => {
    const currentItems = getCart();
    const stored = localStorage.getItem("paty_user");
    const token = localStorage.getItem("paty_token");
    startTransition(() => {
      setItems(currentItems);
      if (stored) {
        const currentUser = JSON.parse(stored) as { name: string; email: string };
        setUser(currentUser);
        setForm((current) => ({ ...current, name: currentUser.name, email: currentUser.email }));
      }
    });

    if (token) {
      fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
        .then(async (response) => {
          if (!response.ok) throw new Error("Não foi possível carregar suas preferências de pagamento.");
          const result = await response.json();
          const methods = result.user.paymentMethods as string[];
          if (methods.length) {
            setAvailableMethods(methods);
            setForm((current) => ({ ...current, paymentMethod: methods[0] }));
          }
        })
        .catch((loadError: unknown) => {
          setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar as preferências.");
        });
    }
  }, []);

  const subtotal = cartSubtotal(items);

  function change(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (["address", "number", "neighborhood", "city", "state", "postalCode"].includes(field)) {
      quoteVersion.current += 1;
      setDeliveryFee(null);
      setShippingMessage("");
      setShippingLoading(false);
    }
  }

  const canQuote = Boolean(
    form.address.trim()
    && form.number.trim()
    && form.neighborhood.trim().length >= 2
    && form.city.trim().length >= 2
    && form.state.trim().length === 2
    && form.postalCode.trim().length >= 5,
  );

  async function quoteDelivery() {
    const token = localStorage.getItem("paty_token");
    if (!token) {
      router.push("/login");
      return;
    }
    if (!canQuote) {
      setError("Preencha rua, número, bairro, cidade, estado e CEP para calcular a taxa.");
      return;
    }

    const requestVersion = ++quoteVersion.current;
    setShippingLoading(true);
    setError("");
    setShippingMessage("");
    try {
      const response = await fetch(`${API_URL}/api/addresses/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          street: form.address,
          number: form.number,
          neighborhood: form.neighborhood,
          city: form.city,
          state: form.state.toUpperCase(),
          postalCode: form.postalCode,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível calcular a taxa de entrega.");
      if (requestVersion !== quoteVersion.current) return;

      setDeliveryFee(Number(result.fee));
      setShippingMessage(result.method === "neighborhood"
        ? `Taxa definida pela loja para ${result.neighborhood}: ${price(result.fee)}.`
        : `Este bairro não tem taxa própria; foi aplicado o cálculo por distância: ${price(result.fee)}.`);
    } catch (quoteError) {
      if (requestVersion !== quoteVersion.current) return;
      setDeliveryFee(null);
      setError(quoteError instanceof Error ? quoteError.message : "Não foi possível calcular a taxa de entrega.");
    } finally {
      if (requestVersion === quoteVersion.current) setShippingLoading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = localStorage.getItem("paty_token");
    if (!token) {
      router.push("/login");
      return;
    }
    if (deliveryFee === null) {
      setError("Calcule a taxa de entrega pelo bairro antes de confirmar o pedido.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.id, quantity: item.quantity })),
          customerName: form.name,
          customerEmail: form.email,
          phone: form.phone,
          address: form.address,
          addressNumber: form.number,
          neighborhood: form.neighborhood,
          city: form.city,
          state: form.state.toUpperCase(),
          postalCode: form.postalCode,
          deliveryDate: form.deliveryDate || undefined,
          paymentMethod: form.paymentMethod,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível criar o pedido.");
      saveCart([]);
      router.push(`/pedido/${result.id}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Não foi possível criar o pedido.");
    } finally {
      setLoading(false);
    }
  }

  if (!items.length) {
    return (
      <div className="min-h-screen bg-[#f7f4f0]">
        <StoreHeader />
        <main className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="text-3xl font-semibold">Seu carrinho está vazio</h1>
          <Link href="/" className="mt-5 inline-block font-bold text-[#8d6f1d]">Voltar para a loja</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f4f0] text-[#2d1d1e]">
      <StoreHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 md:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#8d6f1d]">Último passo</p>
        <h1 className="mt-2 text-4xl font-semibold">Entrega e pagamento</h1>
        {!user && (
          <p className="mt-4 rounded-xl bg-[#f5e7aa] px-4 py-3 text-sm">
            Você precisa <Link href="/login" className="font-bold underline">entrar</Link> para finalizar a compra.
          </p>
        )}

        <form onSubmit={submit} className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="space-y-6">
            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-xl font-semibold">Seus dados</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">Nome completo
                  <input required value={form.name} onChange={(event) => change("name", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">E-mail
                  <input required type="email" value={form.email} onChange={(event) => change("email", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Telefone
                  <input required value={form.phone} onChange={(event) => change("phone", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-xl font-semibold">Endereço de entrega</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">Rua
                  <input required value={form.address} onChange={(event) => change("address", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Número
                  <input required value={form.number} onChange={(event) => change("number", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Bairro
                  <input required minLength={2} value={form.neighborhood} onChange={(event) => change("neighborhood", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Cidade
                  <input required minLength={2} value={form.city} onChange={(event) => change("city", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Estado
                  <input required minLength={2} maxLength={2} value={form.state} onChange={(event) => change("state", event.target.value.toUpperCase())} placeholder="RJ" className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 uppercase" />
                </label>
                <label className="text-sm font-semibold">CEP
                  <input required minLength={5} value={form.postalCode} onChange={(event) => change("postalCode", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Data preferida
                  <input type="date" value={form.deliveryDate} onChange={(event) => change("deliveryDate", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
              </div>
              <button
                type="button"
                disabled={!canQuote || shippingLoading}
                onClick={() => void quoteDelivery()}
                className="mt-5 rounded-xl border border-[#d9c074] px-4 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {shippingLoading ? "Calculando taxa..." : "Calcular taxa de entrega"}
              </button>
              {shippingMessage && <p role="status" className="mt-3 text-sm font-semibold text-[#355b31]">{shippingMessage}</p>}
            </div>

            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-xl font-semibold">Forma de pagamento</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {paymentOptions.filter(([value]) => !availableMethods || availableMethods.includes(value)).map(([value, label]) => (
                  <label key={value} className={`cursor-pointer rounded-xl border p-4 text-sm font-bold ${form.paymentMethod === value ? "border-[#c69d2f] bg-[#fff8e5]" : "border-[#eadbb1]"}`}>
                    <input type="radio" name="payment" value={value} checked={form.paymentMethod === value} onChange={(event) => change("paymentMethod", event.target.value)} className="mr-2" />
                    {label}
                  </label>
                ))}
              </div>
              <p className="mt-4 text-xs text-[#6a5555]">O pagamento será confirmado pela equipe após a revisão do pedido.</p>
            </div>
          </section>

          <aside className="h-fit rounded-[24px] bg-[#2d1d1e] p-6 text-white">
            <h2 className="text-xl font-semibold">Resumo do pedido</h2>
            <div className="mt-5 space-y-3 text-sm text-[#eadfdb]">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between gap-3">
                  <span>{item.quantity}x {item.name}</span>
                  <span>{price(Number(item.price) * item.quantity)}</span>
                </div>
              ))}
              <div className="border-t border-[#594143] pt-3">
                <div className="flex justify-between">
                  <span>Entrega</span>
                  <span>{deliveryFee === null ? "Calcule pelo bairro" : price(deliveryFee)}</span>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-between text-lg font-bold">
              <span>Total</span>
              <span>{deliveryFee === null ? "—" : price(subtotal + deliveryFee)}</span>
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-[#7c3f3b] px-3 py-2 text-xs">{error}</p>}
            <button disabled={loading || shippingLoading || !user || deliveryFee === null} className="mt-6 w-full rounded-2xl bg-[#f3d77d] px-5 py-3 font-bold text-[#2d1d1e] disabled:opacity-50">
              {loading ? "Enviando pedido..." : "Confirmar pedido"}
            </button>
          </aside>
        </form>
      </main>
    </div>
  );
}
