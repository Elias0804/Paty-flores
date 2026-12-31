"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import StoreHeader from "../../../components/StoreHeader";
import { API_URL, price } from "../../../lib/store";
import { DEFAULT_STOREFRONT_SETTINGS, getWhatsAppNumber, type StorefrontSettings } from "../../../lib/storefront";

const steps = [
  { key: "PENDING", label: "Pedido recebido" },
  { key: "CONFIRMED", label: "Pagamento confirmado" },
  { key: "PREPARING", label: "Em preparo" },
  { key: "OUT_FOR_DELIVERY", label: "Saiu para entrega" },
  { key: "DELIVERED", label: "Entregue" },
];

type Order = {
  id: string;
  status: string;
  total: number | string;
  fulfillmentMethod: "DELIVERY" | "PICKUP";
  paymentMethod: string;
  customerName: string;
  phone: string;
  address: string;
  addressNumber: string;
  neighborhood: string;
  city: string;
  recipientName?: string | null;
  recipientMessage?: string | null;
  anonymousGift?: boolean;
  paymentInstructions?: string | null;
  subtotal: number | string;
  deliveryFee: number | string;
  giftFee: number | string;
  items: { id: string; name: string; quantity: number; price: number | string }[];
  relatedOrders?: Order[];
};

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [storefront, setStorefront] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    params.then(({ id }) => {
      const token = localStorage.getItem("paty_token");
      fetch(`${API_URL}/api/orders/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .then((response) => response.ok ? response.json() : null)
        .then((result) => { if (active) setOrder(result); })
        .finally(() => { if (active) setLoading(false); });
    });
    fetch(`${API_URL}/api/storefront`)
      .then((response) => response.ok ? response.json() : null)
      .then((result) => { if (active && result) setStorefront(result); });
    return () => { active = false; };
  }, [params]);

  const whatsappLink = useMemo(() => {
    if (!order) return null;
    const orders = order.relatedOrders ?? [order];
    const number = getWhatsAppNumber(storefront.whatsappPhone);
    if (!number) return null;
    const paymentLabel = order.paymentMethod === "PIX" ? "Pix"
      : order.paymentMethod === "PAYMENT_LINK" ? "link de pagamento"
        : "atendimento WhatsApp";
    const items = orders.flatMap((recipientOrder) => [
      recipientOrder.recipientName ? `Destinatário: ${recipientOrder.recipientName}` : "",
      ...recipientOrder.items.map((item) => `${item.quantity}x ${item.name}`),
    ].filter(Boolean)).join("\n");
    const fulfillment = orders.map((recipientOrder) => recipientOrder.fulfillmentMethod === "PICKUP"
      ? `Retirada na loja (${storefront.storeAddress})`
      : `Entrega para ${recipientOrder.recipientName || "destinatário"}: ${recipientOrder.address}, ${recipientOrder.addressNumber}, ${recipientOrder.neighborhood} - ${recipientOrder.city}`).join("\n");
    const total = orders.reduce((sum, recipientOrder) => sum + Number(recipientOrder.total), 0);
    const message = [
      "Olá! Gostaria de concluir o pagamento deste pedido:",
      `Pedido: ${order.id}`,
      `Cliente: ${order.customerName}`,
      `Telefone: ${order.phone}`,
      `Itens:\n${items}`,
      fulfillment,
      `Forma de pagamento: ${paymentLabel}`,
      `Total: ${price(total)}`,
    ].join("\n");
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }, [order, storefront.storeAddress, storefront.whatsappPhone]);

  if (loading) {
    return <div className="min-h-screen bg-[#f7f4f0]"><StoreHeader /><main className="p-20 text-center">Carregando pedido...</main></div>;
  }
  if (!order) {
    return <div className="min-h-screen bg-[#f7f4f0]"><StoreHeader /><main className="p-20 text-center"><h1 className="text-2xl font-semibold">Pedido não encontrado</h1><Link href="/conta" className="mt-4 inline-block font-bold text-[#8d6f1d]">Voltar para minha conta</Link></main></div>;
  }

  const current = steps.findIndex((step) => step.key === order.status);
  const relatedOrders = order.relatedOrders ?? [order];
  const total = relatedOrders.reduce((sum, relatedOrder) => sum + Number(relatedOrder.total), 0);
  return (
    <div className="min-h-screen bg-[#f7f4f0] text-[#2d1d1e]">
      <StoreHeader />
      <main className="mx-auto max-w-3xl px-4 py-12 md:px-8">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f5e7aa] text-2xl">✓</div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.25em] text-[#8d6f1d]">Pedido recebido</p>
          <h1 className="mt-2 text-4xl font-semibold">Obrigado pela sua compra</h1>
          <p className="mt-3 text-[#6a5555]">Pedido #{order.id.slice(-8)}</p>
        </div>
        <section className="mt-10 rounded-[24px] border border-[#eadbb1] bg-white p-6">
          <div className="grid gap-5 sm:grid-cols-5">
            {steps.map((step, index) => (
              <div key={step.key} className="text-center">
                <div className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${index <= current ? "bg-[#e0b63b] text-[#2d1d1e]" : "bg-[#eee8e0] text-[#8b7b7b]"}`}>{index + 1}</div>
                <p className="mt-2 text-xs font-semibold text-[#6a5555]">{step.label}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="mt-6 rounded-[24px] border border-[#eadbb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Resumo da compra</h2>
          <div className="mt-5 space-y-5">
            {relatedOrders.map((recipientOrder) => (
              <div key={recipientOrder.id} className="border-b border-[#eadbb1] pb-5 last:border-0 last:pb-0">
                <h3 className="font-semibold">{recipientOrder.recipientName ? `Para ${recipientOrder.recipientName}` : "Retirada na loja"}</h3>
                <p className="mt-1 text-sm text-[#6a5555]">
                  {recipientOrder.fulfillmentMethod === "PICKUP"
                    ? `Retirada na loja: ${storefront.storeAddress}${storefront.storeAddressReference ? ` (${storefront.storeAddressReference})` : ""}.`
                    : `Entrega em: ${recipientOrder.address}, ${recipientOrder.addressNumber}, ${recipientOrder.neighborhood} - ${recipientOrder.city}.`}
                </p>
                <div className="mt-3 space-y-2">
                  {recipientOrder.items.map((item) => <div key={item.id} className="flex justify-between text-sm"><span>{item.quantity}x {item.name}</span><span>{price(Number(item.price) * item.quantity)}</span></div>)}
                </div>
                <div className="mt-3 space-y-1 text-sm text-[#6a5555]">
                  <div className="flex justify-between"><span>Subtotal</span><span>{price(recipientOrder.subtotal)}</span></div>
                  <div className="flex justify-between"><span>Entrega</span><span>{price(recipientOrder.deliveryFee)}</span></div>
                  {Number(recipientOrder.giftFee) > 0 && <div className="flex justify-between"><span>Impressão de mensagem</span><span>{price(recipientOrder.giftFee)}</span></div>}
                </div>
                {recipientOrder.recipientMessage && <p className="mt-4 rounded-xl bg-[#fff8e5] p-4 text-sm"><strong>Mensagem para o destinatário:</strong><br />{recipientOrder.recipientMessage}</p>}
                {recipientOrder.anonymousGift && <p className="mt-3 text-sm font-semibold text-[#8d6f1d]">Pedido enviado como presente anônimo.</p>}
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-between border-t border-[#eadbb1] pt-4 font-bold"><span>Total da compra</span><span>{price(total)}</span></div>
        </section>
        <section className="mt-6 rounded-[24px] border border-[#eadbb1] bg-white p-6">
          <h2 className="text-xl font-semibold">Concluir pagamento</h2>
          <p className="mt-2 text-sm text-[#6a5555]">A equipe confirmará o pagamento e o pedido. A loja recebe pedidos online das 8h às 17h, horário de Brasília.</p>
          {relatedOrders.some((recipientOrder) => recipientOrder.paymentInstructions) ? (
            <div className="mt-4 space-y-3">
              {relatedOrders.filter((recipientOrder) => recipientOrder.paymentInstructions).map((recipientOrder) => (
                <div key={recipientOrder.id} className="rounded-xl bg-[#fff8e5] p-4 text-sm">
                  <strong>Instruções da loja{recipientOrder.recipientName ? ` · ${recipientOrder.recipientName}` : ""}:</strong>
                  <p className="mt-2 whitespace-pre-wrap">{recipientOrder.paymentInstructions}</p>
                </div>
              ))}
            </div>
          ) : (
            <>
              {order.paymentMethod === "PIX" && <p className="mt-4 break-all rounded-xl bg-[#fff8e5] p-4 text-sm"><strong>Chave Pix:</strong> {storefront.pixKey || "A equipe enviará os dados de pagamento pelo WhatsApp."}</p>}
              {order.paymentMethod === "PAYMENT_LINK" && storefront.paymentLink && (
                <a href={storefront.paymentLink} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-full border border-[#d9c074] px-5 py-3 text-sm font-bold text-[#6d5118]">Abrir link de pagamento</a>
              )}
            </>
          )}
          {whatsappLink ? (
            <a href={whatsappLink} target="_blank" rel="noreferrer" className="mt-4 flex w-full justify-center rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white">
              {order.paymentMethod === "WHATSAPP" ? "Enviar pedido para a equipe no WhatsApp" : "Avisar a equipe pelo WhatsApp"}
            </a>
          ) : (
            <p className="mt-4 rounded-xl bg-[#fff8e5] p-4 text-sm">O WhatsApp comercial ainda não foi configurado. A equipe poderá entrar em contato pelo telefone informado no pedido.</p>
          )}
        </section>
        <div className="mt-6 text-center">
          <Link href="/produtos" className="rounded-full bg-[#2d1d1e] px-6 py-3 text-sm font-bold text-white">Continuar comprando</Link>
        </div>
      </main>
    </div>
  );
}
