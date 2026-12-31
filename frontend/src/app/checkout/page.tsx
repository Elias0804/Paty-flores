"use client";

import Link from "next/link";
import { FormEvent, startTransition, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import StoreHeader from "../../components/StoreHeader";
import { API_URL, cartSubtotal, getCart, price, saveCart, type CartItem } from "../../lib/store";
import { DEFAULT_STOREFRONT_SETTINGS, type StorefrontSettings } from "../../lib/storefront";

const paymentOptions: [string, string][] = [["PIX", "Pix"], ["WHATSAPP", "Pagar pelo WhatsApp"], ["PAYMENT_LINK", "Link de pagamento"]];
const GIFT_FEE = 5;

type SavedAddress = {
  id: string;
  label: string;
  recipientName: string;
  street: string;
  number: string;
  complement?: string | null;
  neighborhood: string;
  city: string;
  state: string;
  postalCode: string;
  recipientMessage?: string | null;
  anonymousGift?: boolean;
  deliveryRate?: { fee: number | string; method: "street" | "neighborhood"; location: string } | null;
  deliveryUnavailable?: string | null;
};

type GiftOptions = { gift: boolean; recipientMessage: string; anonymousGift: boolean };
type DeliveryQuote = { fee?: number; error?: string };
type DeliveryQuoteResult = { key: string; values: Record<string, DeliveryQuote> };

function isOnlineOrderingOpen() {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return hour >= 8 && hour < 17;
}

export default function CheckoutPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [user, setUser] = useState<{ name: string; email: string; whatsappNumber?: string | null } | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressIds, setSelectedAddressIds] = useState<string[]>([]);
  const [assignments, setAssignments] = useState<Record<string, Record<string, number>>>({});
  const [giftOptions, setGiftOptions] = useState<Record<string, GiftOptions>>({});
  const [deliveryQuotes, setDeliveryQuotes] = useState<DeliveryQuoteResult | null>(null);
  const [quoteRefresh, setQuoteRefresh] = useState(0);
  const [fulfillmentMethod, setFulfillmentMethod] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [storefront, setStorefront] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);
  const [onlineOrderOpen, setOnlineOrderOpen] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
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
        const currentUser = JSON.parse(stored) as { name: string; email: string; whatsappNumber?: string | null };
        setUser(currentUser);
        setForm((current) => ({ ...current, name: currentUser.name, email: currentUser.email, phone: currentUser.whatsappNumber ?? "" }));
      }
    });
    if (token) {
      fetch(`${API_URL}/api/addresses`, { headers: { Authorization: `Bearer ${token}` } })
        .then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.message || "Não foi possível carregar seus endereços.");
          setAddresses(result);
          setGiftOptions(Object.fromEntries((result as SavedAddress[]).map((address) => [address.id, {
            gift: false,
            recipientMessage: address.recipientMessage ?? "",
            anonymousGift: address.anonymousGift ?? false,
          }])));
        })
        .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar seus endereços."));
    }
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
  }

  const selectedAddresses = addresses.filter((address) => selectedAddressIds.includes(address.id));
  const deliveryQuoteKey = JSON.stringify([
    quoteRefresh,
    fulfillmentMethod,
    selectedAddresses.map((address) => [
      address.id,
      address.street,
      address.number,
      address.neighborhood,
      address.city,
      address.state,
      address.postalCode,
    ]),
  ]);
  const activeDeliveryQuotes = deliveryQuotes?.key === deliveryQuoteKey ? deliveryQuotes.values : {};

  useEffect(() => {
    if (fulfillmentMethod !== "DELIVERY" || selectedAddressIds.length === 0) return;
    const token = localStorage.getItem("paty_token");
    if (!token) return;
    let active = true;
    Promise.all(selectedAddressIds.map(async (id) => {
      const address = addresses.find((savedAddress) => savedAddress.id === id);
      if (!address) return [id, { error: "Endereço não encontrado." }] as const;
      try {
        const response = await fetch(`${API_URL}/api/addresses/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            street: address.street,
            neighborhood: address.neighborhood,
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Não foi possível calcular a entrega.");
        return [id, { fee: Number(result.fee) }] as const;
      } catch (quoteError) {
        return [id, { error: quoteError instanceof Error ? quoteError.message : "Não foi possível calcular a entrega." }] as const;
      }
    })).then((quotes) => {
      if (active) setDeliveryQuotes({ key: deliveryQuoteKey, values: Object.fromEntries(quotes) });
    });
    return () => { active = false; };
  }, [addresses, deliveryQuoteKey, fulfillmentMethod, quoteRefresh, selectedAddressIds]);

  const allocationIsComplete = selectedAddresses.length > 0
    && selectedAddresses.every((address) => items.some((item) => (assignments[address.id]?.[item.id] ?? 0) > 0))
    && items.every((item) => selectedAddresses.reduce(
      (sum, address) => sum + (assignments[address.id]?.[item.id] ?? 0),
      0,
    ) === item.quantity);
  const recipientDeliveryFee = selectedAddresses.reduce((sum, address) => sum + (activeDeliveryQuotes[address.id]?.fee ?? 0), 0);
  const giftFee = selectedAddresses.reduce((sum, address) => {
    const options = giftOptions[address.id];
    return sum + (options?.gift && options.recipientMessage.trim() ? GIFT_FEE : 0);
  }, 0);
  const quotesAreReady = selectedAddresses.length > 0 && selectedAddresses.every((address) =>
    activeDeliveryQuotes[address.id]?.fee !== undefined && !activeDeliveryQuotes[address.id]?.error,
  );
  const finalTotal = fulfillmentMethod === "PICKUP" ? subtotal : subtotal + recipientDeliveryFee + giftFee;

  function toggleAddress(addressId: string, checked: boolean) {
    setSelectedAddressIds((current) => checked
      ? [...current, addressId]
      : current.filter((id) => id !== addressId));
    setQuoteRefresh((current) => current + 1);
    if (checked) {
      setAssignments((current) => ({
        ...current,
        [addressId]: current[addressId] ?? Object.fromEntries(items.map((item) => [item.id, 0])),
      }));
    }
    setError("");
  }

  function updateAssignment(addressId: string, productId: string, quantity: number) {
    const cartItem = items.find((item) => item.id === productId);
    if (!cartItem) return;
    setAssignments((current) => ({
      ...current,
      [addressId]: {
        ...current[addressId],
        [productId]: Math.max(0, Math.min(cartItem.quantity, quantity || 0)),
      },
    }));
  }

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
    if (fulfillmentMethod === "DELIVERY" && selectedAddressIds.length === 0) {
      setError("Escolha ao menos um endereço salvo para a entrega.");
      return;
    }
    if (fulfillmentMethod === "DELIVERY" && !allocationIsComplete) {
      setError("Distribua todas as quantidades. Cada endereço selecionado precisa receber ao menos um produto.");
      return;
    }
    if (fulfillmentMethod === "DELIVERY" && !quotesAreReady) {
      setError("Confirme a taxa de entrega de cada endereço antes de finalizar.");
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
            recipients: selectedAddresses.map((address) => ({
              addressId: address.id,
              items: items
                .map((item) => ({ productId: item.id, quantity: assignments[address.id]?.[item.id] ?? 0 }))
                .filter((item) => item.quantity > 0),
              gift: giftOptions[address.id]?.gift ?? false,
              ...(giftOptions[address.id]?.gift ? {
                recipientMessage: giftOptions[address.id]?.recipientMessage ?? "",
                anonymousGift: giftOptions[address.id]?.anonymousGift ?? false,
              } : {}),
            })),
          } : {}),
          deliveryDate: form.deliveryDate || undefined,
          paymentMethod: form.paymentMethod,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível criar o pedido.");
      saveCart([]);
      const firstOrderId = result.orders?.[0]?.id ?? result.id;
      if (!firstOrderId) throw new Error("Os pedidos foram criados, mas não foi possível abrir o resumo.");
      router.push(`/pedido/${firstOrderId}`);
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
                        setFulfillmentMethod(method);
                        setQuoteRefresh((current) => current + 1);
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
              <h2 className="text-xl font-semibold">{fulfillmentMethod === "PICKUP" ? "Endereço para retirada" : "Destinatários e presentes"}</h2>
              {fulfillmentMethod === "PICKUP" ? (
                <div className="mt-4 rounded-2xl bg-[#fff8e5] p-4 text-sm leading-6">
                  <p className="font-semibold">{storefront.storeAddress}</p>
                  {storefront.storeAddressReference && <p>{storefront.storeAddressReference}</p>}
                  <p className="mt-2">{storefront.storeHours}. A retirada será combinada após a confirmação do pedido.</p>
                  <p className="mt-2 text-xs">CNPJ {storefront.companyCnpj}</p>
                  {storefront.mapsUrl && <a href={storefront.mapsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-bold text-[#8d6f1d] underline">Abrir localização no mapa</a>}
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <p className="text-sm text-[#6a5555]">Escolha um ou mais endereços salvos e distribua entre eles as quantidades do carrinho.</p>
                  {addresses.length === 0 ? (
                    <div className="rounded-xl bg-[#fff8e5] p-4 text-sm">
                      <p>Você ainda não tem endereços salvos.</p>
                      <Link href="/conta" className="mt-2 inline-block font-bold text-[#8d6f1d] underline">Adicionar destinatários na minha conta</Link>
                    </div>
                  ) : addresses.map((address) => {
                    const selected = selectedAddressIds.includes(address.id);
                    const gift = giftOptions[address.id]?.gift ?? false;
                    const quote = activeDeliveryQuotes[address.id];
                    return (
                      <div key={address.id} className={`rounded-2xl border p-4 ${selected ? "border-[#c69d2f] bg-[#fffdf8]" : "border-[#eadbb1]"}`}>
                        <label className="flex cursor-pointer items-start gap-3">
                          <input type="checkbox" checked={selected} onChange={(event) => toggleAddress(address.id, event.target.checked)} className="mt-1 h-4 w-4" />
                          <span className="text-sm">
                            <strong>{address.label} · {address.recipientName}</strong>
                            <span className="mt-1 block text-[#6a5555]">{address.street}, {address.number}{address.complement ? `, ${address.complement}` : ""}<br />{address.neighborhood}, {address.city} · CEP {address.postalCode}</span>
                          </span>
                        </label>
                        <p className={`mt-2 text-sm ${selected && quote?.error ? "text-[#9b3b32]" : "text-[#355b31]"}`} role={selected && quote?.error ? "alert" : "status"}>
                          {selected
                            ? quote?.error ?? (quote?.fee !== undefined
                              ? `Entrega: ${price(quote.fee)}`
                              : "Consultando a taxa cadastrada...")
                            : address.deliveryRate
                              ? `Entrega: ${price(address.deliveryRate.fee)} · Taxa por ${address.deliveryRate.method === "street" ? "rua" : "bairro"} (${address.deliveryRate.location})`
                              : address.deliveryUnavailable ?? "Taxa de entrega não cadastrada."}
                        </p>
                        {selected && quote?.error && <button type="button" onClick={() => setQuoteRefresh((current) => current + 1)} className="mt-2 text-xs font-bold text-[#8d6f1d] underline">Tentar consultar novamente</button>}
                        {selected && (
                          <div className="mt-4 border-t border-[#eadbb1] pt-4">
                            <p className="text-sm font-semibold">Produtos para {address.recipientName}</p>
                            <div className="mt-3 space-y-3">
                              {items.map((item) => {
                                const allocated = selectedAddresses.reduce((sum, selectedAddress) => sum + (assignments[selectedAddress.id]?.[item.id] ?? 0), 0);
                                return (
                                  <label key={item.id} className="flex items-center justify-between gap-3 text-sm">
                                    <span>{item.name}<span className="ml-2 text-xs text-[#806b6b]">({allocated}/{item.quantity} distribuídos)</span></span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={item.quantity}
                                      step={1}
                                      value={assignments[address.id]?.[item.id] ?? 0}
                                      onChange={(event) => updateAssignment(address.id, item.id, Number(event.target.value))}
                                      className="w-20 rounded-lg border border-[#eadbb1] px-2 py-1 text-center"
                                      aria-label={`Quantidade de ${item.name} para ${address.recipientName}`}
                                    />
                                  </label>
                                );
                              })}
                            </div>
                            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[#eadbb1] p-3 text-sm">
                              <input
                                type="checkbox"
                                checked={gift}
                                onChange={(event) => setGiftOptions((current) => ({
                                  ...current,
                                  [address.id]: { ...current[address.id], gift: event.target.checked },
                                }))}
                                className="mt-1 h-4 w-4"
                              />
                              <span><strong>Enviar como presente</strong><span className="mt-1 block text-xs text-[#6a5555]">A impressão da mensagem custa {price(GIFT_FEE)} por endereço; sem mensagem não há cobrança.</span></span>
                            </label>
                            {gift && (
                              <div className="mt-3 space-y-3">
                                <label className="block text-sm font-semibold">Mensagem para {address.recipientName}
                                  <textarea
                                    maxLength={500}
                                    rows={3}
                                    value={giftOptions[address.id]?.recipientMessage ?? ""}
                                    onChange={(event) => setGiftOptions((current) => ({
                                      ...current,
                                      [address.id]: { ...current[address.id], recipientMessage: event.target.value },
                                    }))}
                                    placeholder="Escreva uma mensagem para acompanhar o presente..."
                                    className="mt-2 w-full resize-y rounded-xl border border-[#eadbb1] px-4 py-3"
                                  />
                                </label>
                                {giftOptions[address.id]?.recipientMessage.trim() && (
                                  <p className="text-xs font-semibold text-[#8d6f1d]">Taxa de impressão desta mensagem: {price(GIFT_FEE)}</p>
                                )}
                                <label className="flex cursor-pointer items-start gap-3 text-sm">
                                  <input
                                    type="checkbox"
                                    checked={giftOptions[address.id]?.anonymousGift ?? false}
                                    onChange={(event) => setGiftOptions((current) => ({
                                      ...current,
                                      [address.id]: { ...current[address.id], anonymousGift: event.target.checked },
                                    }))}
                                    className="mt-1 h-4 w-4"
                                  />
                                  <span>Não revelar meu nome ao destinatário</span>
                                </label>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <Link href="/conta" className="inline-block text-sm font-bold text-[#8d6f1d] underline">Gerenciar minha lista de endereços</Link>
                  <label className="block text-sm font-semibold">Data preferida de entrega
                    <input type="date" value={form.deliveryDate} onChange={(event) => change("deliveryDate", event.target.value)} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 sm:max-w-xs" />
                  </label>
                  {selectedAddresses.length > 0 && (
                    <p className={`text-sm ${allocationIsComplete ? "text-[#355b31]" : "text-[#9b3b32]"}`} role="status">
                      {allocationIsComplete ? "Todos os produtos estão distribuídos." : "Distribua todas as quantidades e envie ao menos um produto para cada endereço selecionado."}
                    </p>
                  )}
                </div>
              )}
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
              <p className="mt-4 text-xs text-[#6a5555]">Ao enviar, o pedido ficará disponível no painel da loja. A equipe poderá responder com a forma e as instruções de pagamento.</p>
              {form.paymentMethod === "PIX" && <p className="mt-2 break-all text-sm"><strong>Chave Pix:</strong> {storefront.pixKey || "A equipe enviará os dados após confirmar o pedido."}</p>}
              {form.paymentMethod === "PAYMENT_LINK" && <p className="mt-2 text-sm">{storefront.paymentLink ? "O link de pagamento será exibido após criar o pedido." : "A equipe enviará um link após confirmar o pedido."}</p>}
              <button
                type="submit"
                disabled={loading || !user || (fulfillmentMethod === "DELIVERY" && (!allocationIsComplete || !quotesAreReady)) || !onlineOrderOpen}
                className="mt-5 w-full rounded-2xl bg-[#2d1d1e] px-5 py-3.5 font-bold text-white disabled:opacity-50"
              >
                {loading ? "Enviando pedido..." : "Finalizar compra"}
              </button>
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
              {fulfillmentMethod === "DELIVERY" && selectedAddresses.map((address) => (
                <div key={address.id} className="flex justify-between gap-3">
                  <span>Entrega · {address.recipientName}</span>
                  <span>{activeDeliveryQuotes[address.id]?.fee === undefined ? "Consultando" : price(activeDeliveryQuotes[address.id].fee!)}</span>
                </div>
              ))}
              {giftFee > 0 && (
                <div className="flex justify-between">
                  <span>Impressão de mensagem</span>
                  <span>{price(giftFee)}</span>
                </div>
              )}
              {fulfillmentMethod === "PICKUP" && <div className="flex justify-between"><span>Retirada</span><span>Grátis</span></div>}
            </div>
            <div className="mt-5 flex justify-between text-lg font-bold">
              <span>Total</span>
              <span>{fulfillmentMethod === "PICKUP" || quotesAreReady ? price(finalTotal) : "—"}</span>
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-[#7c3f3b] px-3 py-2 text-xs">{error}</p>}
            <p className="mt-4 text-center text-xs text-[#eadfdb]">Envie o pedido pelo bloco Forma de pagamento.</p>
          </aside>
        </form>
      </main>
    </div>
  );
}
