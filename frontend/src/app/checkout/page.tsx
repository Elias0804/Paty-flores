"use client";

import Link from "next/link";
import { FormEvent, startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import StoreHeader from "../../components/StoreHeader";
import { API_URL, cartSubtotal, getCart, price, saveCart, type CartItem } from "../../lib/store";
import { DEFAULT_STOREFRONT_SETTINGS, type StorefrontSettings } from "../../lib/storefront";

const paymentOptions: [string, string][] = [["PIX", "Pix"], ["WHATSAPP", "Pagar pelo WhatsApp"], ["PAYMENT_LINK", "Link de pagamento"]];

function isOnlineOrderingOpen() {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return hour >= 8 && hour < 17;
}

export default function CheckoutPage() {
  const router = useRouter();
  const quoteVersion = useRef(0);
  const [items, setItems] = useState<CartItem[]>([]);
  const [user, setUser] = useState<{ name: string; email: string; whatsappNumber?: string | null } | null>(null);
  const [deliveryFee, setDeliveryFee] = useState<number | null>(null);
  const [fulfillmentMethod, setFulfillmentMethod] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [storefront, setStorefront] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);
  const [onlineOrderOpen, setOnlineOrderOpen] = useState(true);
  const [shippingMessage, setShippingMessage] = useState("");
  const [shippingLoading, setShippingLoading] = useState(false);
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "valid" | "invalid">("idle");
  const [cepMessage, setCepMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    number: "",
    neighborhood: "",
    city: "Rio de Janeiro",
    state: "RJ",
    postalCode: "",
    deliveryDate: "",
    paymentMethod: "PIX",
  });

  useEffect(() => {
    const currentItems = getCart();
    const stored = localStorage.getItem("paty_user");
    startTransition(() => {
      setItems(currentItems);
      if (stored) {
        const currentUser = JSON.parse(stored) as { name: string; email: string; whatsappNumber?: string | null };
        setUser(currentUser);
        setForm((current) => ({ ...current, name: currentUser.name, email: currentUser.email, phone: currentUser.whatsappNumber ?? "" }));
      }
    });
    fetch(`${API_URL}/api/storefront`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Não foi possível carregar os dados da loja.");
        setStorefront(result);
      })
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar os dados da loja."));
    const updateOrderHours = () => setOnlineOrderOpen(isOnlineOrderingOpen());
    updateOrderHours();
    const hoursTimer = window.setInterval(updateOrderHours, 60_000);
    return () => window.clearInterval(hoursTimer);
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

  async function validateCheckoutPostalCode(postalCode: string) {
    const cleanedPostalCode = postalCode.replace(/\D/g, "");
    if (cleanedPostalCode.length !== 8) {
      setCepStatus("invalid");
      setCepMessage("Informe um CEP válido com 8 dígitos.");
      return;
    }

    setCepStatus("loading");
    setCepMessage("Validando CEP...");
    try {
      const response = await fetch(`${API_URL}/api/addresses/validate-cep`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postalCode: cleanedPostalCode }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "CEP não encontrado.");

      setForm((current) => ({
        ...current,
        postalCode: result.postalCode,
        address: result.street || current.address,
        neighborhood: result.neighborhood || current.neighborhood,
        city: "Rio de Janeiro",
        state: "RJ",
      }));
      setCepStatus("valid");
      setCepMessage("CEP válido. Os dados do endereço foram preenchidos.");
    } catch (validateError) {
      setCepStatus("invalid");
      setCepMessage(validateError instanceof Error ? validateError.message : "Não foi possível validar o CEP.");
    }
  }

  const canQuote = Boolean(
    fulfillmentMethod === "DELIVERY"
    &&
    form.address.trim()
    && form.number.trim()
    && form.neighborhood.trim().length >= 2
    && form.city === "Rio de Janeiro"
    && form.postalCode.trim().length >= 5,
  );

  const quoteDelivery = useCallback(async () => {
    const token = localStorage.getItem("paty_token");
    if (!token) {
      router.push("/login");
      return;
    }
    if (!canQuote) {
      setError("Preencha rua, número, bairro e CEP para calcular a taxa.");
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
      const locationType = result.method === "street" ? "rua" : "bairro";
      setShippingMessage(`Taxa definida pela loja para ${result.location} (${locationType}): ${price(result.fee)}.`);
    } catch (quoteError) {
      if (requestVersion !== quoteVersion.current) return;
      setDeliveryFee(null);
      setError(quoteError instanceof Error ? quoteError.message : "Não foi possível calcular a taxa de entrega.");
    } finally {
      if (requestVersion === quoteVersion.current) setShippingLoading(false);
    }
  }, [canQuote, form.address, form.city, form.neighborhood, form.number, form.postalCode, form.state, router]);

  useEffect(() => {
    if (fulfillmentMethod !== "DELIVERY" || !canQuote) return;
    const timer = window.setTimeout(() => void quoteDelivery(), 500);
    return () => {
      window.clearTimeout(timer);
      quoteVersion.current += 1;
    };
  }, [canQuote, fulfillmentMethod, quoteDelivery]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = localStorage.getItem("paty_token");
    if (!token) {
      router.push("/login");
      return;
    }
    if (!onlineOrderOpen) {
      setError("Os pedidos online são recebidos das 8h às 17h, horário de Brasília. A loja física funciona 24 horas.");
      return;
    }
    if (fulfillmentMethod === "DELIVERY" && deliveryFee === null) {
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
          fulfillmentMethod,
          ...(fulfillmentMethod === "DELIVERY" ? {
            address: form.address,
            addressNumber: form.number,
            neighborhood: form.neighborhood,
            city: form.city,
            state: form.state.toUpperCase(),
            postalCode: form.postalCode,
          } : {}),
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

  const finalDeliveryFee = fulfillmentMethod === "PICKUP" ? 0 : deliveryFee;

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
        <p className={`mt-4 rounded-xl px-4 py-3 text-sm ${onlineOrderOpen ? "bg-[#edf6e9] text-[#355b31]" : "bg-[#fff3f0] text-[#8b3830]"}`} role="status">
          {storefront.onlineOrderHours}. {storefront.storeHours}.
          {!onlineOrderOpen && " No momento, o checkout está fechado; você pode voltar entre 8h e 17h."}
        </p>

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
                <label className="text-sm font-semibold">Telefone / WhatsApp
                  <input required type="tel" value={form.phone} onChange={(event) => change("phone", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-xl font-semibold">Como deseja receber?</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {([
                  ["DELIVERY", "Receber por entrega"],
                  ["PICKUP", "Retirar na loja"],
                ] as const).map(([method, label]) => (
                  <label key={method} className={`cursor-pointer rounded-xl border p-4 text-sm font-bold ${fulfillmentMethod === method ? "border-[#c69d2f] bg-[#fff8e5]" : "border-[#eadbb1]"}`}>
                    <input
                      type="radio"
                      name="fulfillment"
                      checked={fulfillmentMethod === method}
                      onChange={() => {
                        quoteVersion.current += 1;
                        setFulfillmentMethod(method);
                        setDeliveryFee(null);
                        setShippingMessage("");
                        setShippingLoading(false);
                        setError("");
                      }}
                      className="mr-2"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-xl font-semibold">{fulfillmentMethod === "PICKUP" ? "Endereço para retirada" : "Endereço de entrega"}</h2>
              {fulfillmentMethod === "PICKUP" ? (
                <div className="mt-4 rounded-2xl bg-[#fff8e5] p-4 text-sm leading-6">
                  <p className="font-semibold">{storefront.storeAddress}</p>
                  {storefront.storeAddressReference && <p>{storefront.storeAddressReference}</p>}
                  <p className="mt-2">{storefront.storeHours}. A retirada será combinada após a confirmação do pedido.</p>
                  <p className="mt-2 text-xs">CNPJ {storefront.companyCnpj}</p>
                  {storefront.mapsUrl && <a href={storefront.mapsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-bold text-[#8d6f1d] underline">Abrir localização no mapa</a>}
                </div>
              ) : (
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
                  <input required value="Rio de Janeiro" readOnly className="mt-2 w-full cursor-not-allowed rounded-xl border border-[#eadbb1] bg-[#f7f4f0] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">CEP
                  <input
                    required
                    minLength={8}
                    maxLength={9}
                    inputMode="numeric"
                    value={form.postalCode}
                    onChange={(event) => {
                      const postalCode = event.target.value.replace(/\D/g, "").slice(0, 8);
                      change("postalCode", postalCode.replace(/^(\d{5})(\d{3})$/, "$1-$2"));
                      setCepStatus("idle");
                      setCepMessage("");
                    }}
                    onBlur={(event) => void validateCheckoutPostalCode(event.target.value)}
                    placeholder="00000-000"
                    className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3"
                  />
                  {cepMessage && (
                    <span className={`mt-2 block text-xs ${cepStatus === "valid" ? "text-[#355b31]" : cepStatus === "loading" ? "text-[#6a5555]" : "text-[#9b3b32]"}`} role="status">
                      {cepMessage}
                    </span>
                  )}
                </label>
                <label className="text-sm font-semibold">Data preferida
                  <input type="date" value={form.deliveryDate} onChange={(event) => change("deliveryDate", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
              </div>
              )}
              {fulfillmentMethod === "DELIVERY" && (
              <p className="mt-5 text-sm text-[#6a5555]">
                {shippingLoading ? "Calculando a taxa para este endereço..." : "A taxa aparece automaticamente após preencher o endereço."}
              </p>
              )}
              {shippingMessage && <p role="status" className="mt-3 text-sm font-semibold text-[#355b31]">{shippingMessage}</p>}
            </div>

            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-xl font-semibold">Forma de pagamento</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {paymentOptions.map(([value, label]) => (
                  <label key={value} className={`cursor-pointer rounded-xl border p-4 text-sm font-bold ${form.paymentMethod === value ? "border-[#c69d2f] bg-[#fff8e5]" : "border-[#eadbb1]"}`}>
                    <input type="radio" name="payment" value={value} checked={form.paymentMethod === value} onChange={(event) => change("paymentMethod", event.target.value)} className="mr-2" />
                    {label}
                  </label>
                ))}
              </div>
              <p className="mt-4 text-xs text-[#6a5555]">O pagamento será confirmado pela equipe após a revisão do pedido.</p>
              {form.paymentMethod === "PIX" && <p className="mt-2 break-all text-sm"><strong>Chave Pix:</strong> {storefront.pixKey || "A equipe enviará os dados após confirmar o pedido."}</p>}
              {form.paymentMethod === "PAYMENT_LINK" && <p className="mt-2 text-sm">{storefront.paymentLink ? "O link de pagamento será exibido após criar o pedido." : "A equipe enviará um link após confirmar o pedido."}</p>}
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
                  <span>{fulfillmentMethod === "PICKUP" ? "Retirada" : "Entrega"}</span>
                  <span>{finalDeliveryFee === null ? "Aguardando endereço" : price(finalDeliveryFee)}</span>
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-between text-lg font-bold">
              <span>Total</span>
              <span>{finalDeliveryFee === null ? "—" : price(subtotal + finalDeliveryFee)}</span>
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-[#7c3f3b] px-3 py-2 text-xs">{error}</p>}
            <button disabled={loading || shippingLoading || !user || (fulfillmentMethod === "DELIVERY" && deliveryFee === null) || !onlineOrderOpen} className="mt-6 w-full rounded-2xl bg-[#f3d77d] px-5 py-3 font-bold text-[#2d1d1e] disabled:opacity-50">
              {loading ? "Enviando pedido..." : onlineOrderOpen ? "Confirmar pedido" : "Pedidos online fechados"}
            </button>
          </aside>
        </form>
      </main>
    </div>
  );
}
