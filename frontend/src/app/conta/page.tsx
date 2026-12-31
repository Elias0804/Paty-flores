"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FormEvent, startTransition, useEffect, useMemo, useState } from "react";
import StoreHeader from "../../components/StoreHeader";
import { API_URL, price, type Product } from "../../lib/store";

type Session = { id: string; name: string; email: string; role: string; whatsappNumber?: string | null; whatsappVerified?: boolean; priceAlertsOptIn?: boolean };
type Address = {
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
type Order = {
  id: string;
  status: string;
  total: number | string;
  createdAt: string;
  items: { name: string; quantity: number }[];
};
type Tab = "catalog" | "profile" | "addresses" | "payments" | "orders";
type PaymentMethod = "PIX" | "CARD";
type AddressForm = Omit<Address, "id">;

const paymentOptions: { value: PaymentMethod; label: string; description: string }[] = [
  { value: "PIX", label: "Pix", description: "Pagamento rápido por Pix" },
  { value: "CARD", label: "Cartão", description: "Cartão de crédito ou débito" },
];

const emptyAddress: AddressForm = {
  label: "Casa",
  recipientName: "",
  street: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "Rio de Janeiro",
  state: "RJ",
  postalCode: "",
  recipientMessage: "",
  anonymousGift: false,
};

const tabs: { id: Tab; label: string }[] = [
  { id: "catalog", label: "Loja e categorias" },
  { id: "profile", label: "Meu perfil" },
  { id: "addresses", label: "Endereços" },
  { id: "payments", label: "Formas de pagamento" },
  { id: "orders", label: "Meus pedidos" },
];

export default function AccountPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("catalog");
  const [selectedCategory, setSelectedCategory] = useState("Todas");
  const [profileForm, setProfileForm] = useState({ name: "", email: "", whatsappNumber: "", priceAlertsOptIn: false });
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddress);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "valid" | "invalid">("idle");
  const [cepMessage, setCepMessage] = useState("");
  const [whatsappCode, setWhatsappCode] = useState("");
  const [whatsappCodeRequested, setWhatsappCodeRequested] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("paty_token");
    const storedUser = localStorage.getItem("paty_user");
    if (!token || !storedUser) {
      startTransition(() => setLoading(false));
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };
    async function loadAccount() {
      try {
        const [profileResponse, ordersResponse, addressesResponse, productsResponse, categoriesResponse] = await Promise.all([
          fetch(`${API_URL}/api/auth/me`, { headers }),
          fetch(`${API_URL}/api/orders/mine`, { headers }),
          fetch(`${API_URL}/api/addresses`, { headers }),
          fetch(`${API_URL}/api/products`),
          fetch(`${API_URL}/api/categories`),
        ]);
        if (!profileResponse.ok || !ordersResponse.ok || !addressesResponse.ok || !productsResponse.ok || !categoriesResponse.ok) {
          throw new Error("Não foi possível carregar todos os dados da sua conta.");
        }

        const [profileData, orderData, addressData, productData, categoryData] = await Promise.all([
          profileResponse.json(),
          ordersResponse.json(),
          addressesResponse.json(),
          productsResponse.json(),
          categoriesResponse.json(),
        ]);
        const user = profileData.user as Session & { paymentMethods?: PaymentMethod[] };
        setSession(user);
        setProfileForm({
          name: user.name,
          email: user.email,
          whatsappNumber: user.whatsappNumber ?? "",
          priceAlertsOptIn: user.priceAlertsOptIn ?? false,
        });
        setPaymentMethods((user.paymentMethods ?? []).filter((method) => method === "PIX" || method === "CARD"));
        localStorage.setItem("paty_user", JSON.stringify(user));
        setOrders(orderData);
        setAddresses(addressData);
        setProducts(productData);
        setCategories((categoryData as Array<string | { name: string }>).map((category) =>
          typeof category === "string" ? category : category.name
        ));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar sua conta.");
      } finally {
        setLoading(false);
      }
    }

    void loadAccount();
  }, []);

  const filteredProducts = useMemo(
    () => selectedCategory === "Todas" ? products : products.filter((product) => product.category === selectedCategory),
    [products, selectedCategory],
  );

  async function persistProfile(successMessage: string) {
    const token = localStorage.getItem("paty_token");
    if (!token) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/me`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...profileForm, paymentMethods }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível salvar seus dados.");
      if (result.user.whatsappNumber !== session?.whatsappNumber) setWhatsappCodeRequested(false);
      setSession(result.user);
      setProfileForm({
        name: result.user.name,
        email: result.user.email,
        whatsappNumber: result.user.whatsappNumber ?? "",
        priceAlertsOptIn: result.user.priceAlertsOptIn ?? false,
      });
      localStorage.setItem("paty_user", JSON.stringify(result.user));
      window.dispatchEvent(new Event("auth-updated"));
      setMessage(successMessage);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar seus dados.");
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    await persistProfile("Seus dados foram atualizados.");
  }

  async function requestWhatsappVerification() {
    const token = localStorage.getItem("paty_token");
    if (!token) return;
    if (profileForm.whatsappNumber.replace(/\D/g, "") !== (session?.whatsappNumber ?? "")) {
      setError("Salve o número atualizado antes de solicitar a verificação.");
      return;
    }
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/whatsapp/verification/request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível solicitar a verificação.");
      setWhatsappCodeRequested(true);
      setMessage(result.message);
    } catch (verificationError) {
      setError(verificationError instanceof Error ? verificationError.message : "Não foi possível solicitar a verificação.");
    }
  }

  async function confirmWhatsappVerification() {
    const token = localStorage.getItem("paty_token");
    if (!token) return;
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/whatsapp/verification/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: whatsappCode }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível confirmar o código.");
      setSession((current) => current ? { ...current, whatsappVerified: true } : current);
      setWhatsappCodeRequested(false);
      setWhatsappCode("");
      setMessage(result.message);
    } catch (verificationError) {
      setError(verificationError instanceof Error ? verificationError.message : "Não foi possível confirmar o código.");
    }
  }

  async function validatePostalCode(postalCode: string) {
    const cleanedPostalCode = postalCode.replace(/\D/g, "");
    if (cleanedPostalCode.length !== 8) {
      setCepStatus("invalid");
      setCepMessage("Informe um CEP válido com 8 dígitos.");
      return false;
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

      setAddressForm((current) => ({
        ...current,
        postalCode: result.postalCode,
        street: result.street || current.street,
        neighborhood: result.neighborhood || current.neighborhood,
        city: "Rio de Janeiro",
        state: "RJ",
      }));
      setCepStatus("valid");
      setCepMessage("CEP válido. Os dados foram preenchidos automaticamente.");
      return true;
    } catch (validateError) {
      setCepStatus("invalid");
      setCepMessage(validateError instanceof Error ? validateError.message : "Não foi possível validar o CEP.");
      return false;
    }
  }

  async function addAddress(event: FormEvent) {
    event.preventDefault();
    const token = localStorage.getItem("paty_token");
    if (!token) return;
    if (!(await validatePostalCode(addressForm.postalCode))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/addresses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(addressForm),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível salvar o endereço.");
      setAddresses((current) => [{ ...result.address, deliveryRate: result.shipping, deliveryUnavailable: null }, ...current]);
      setAddressForm(emptyAddress);
      setCepStatus("idle");
      setCepMessage("");
      setMessage("Endereço de entrega adicionado.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o endereço.");
    } finally {
      setSaving(false);
    }
  }

  async function removeAddress(id: string) {
    const token = localStorage.getItem("paty_token");
    if (!token) return;
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/addresses/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Não foi possível remover este endereço.");
      setAddresses((current) => current.filter((address) => address.id !== id));
      setMessage("Endereço removido.");
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Não foi possível remover este endereço.");
    }
  }

  function logout() {
    localStorage.removeItem("paty_token");
    localStorage.removeItem("paty_user");
    setSession(null);
    window.dispatchEvent(new Event("auth-updated"));
    router.replace("/login");
  }

  if (loading) {
    return <div className="min-h-screen bg-[#f7f4f0]"><StoreHeader /><main className="mx-auto max-w-6xl px-4 py-16 text-[#6a5555]">Carregando sua conta...</main></div>;
  }

  if (!session) {
    return <div className="min-h-screen bg-[#f7f4f0] text-[#2d1d1e]"><StoreHeader /><main className="mx-auto max-w-3xl px-4 py-16"><h1 className="text-4xl font-semibold">Sua área pessoal</h1><p className="mt-3 text-[#6a5555]">Entre para acessar o catálogo, seus pedidos e seus dados de entrega.</p><Link href="/login" className="mt-7 inline-block rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white">Entrar</Link></main></div>;
  }

  return (
    <div className="min-h-screen bg-[#f7f4f0] text-[#2d1d1e]">
      <StoreHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 md:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Área do cliente</p>
            <h1 className="mt-2 text-4xl font-semibold">Olá, {session.name.split(" ")[0]}.</h1>
            <p className="mt-2 text-[#6a5555]">Encontre seus produtos e mantenha seus dados de compra atualizados.</p>
          </div>
          <div className="flex gap-2">
            {session.role === "ADMIN" && <Link href="/admin" className="rounded-full border border-[#d9c074] px-4 py-2 text-sm font-bold">Painel admin</Link>}
            <button onClick={logout} className="rounded-full border border-[#d9c074] px-4 py-2 text-sm font-bold">Sair e trocar conta</button>
          </div>
        </div>

        <nav className="mt-8 flex gap-2 overflow-x-auto rounded-2xl border border-[#eadbb1] bg-white p-2" aria-label="Menu da conta">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setActiveTab(tab.id); setMessage(""); setError(""); }}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`shrink-0 rounded-xl px-4 py-3 text-sm font-semibold transition ${activeTab === tab.id ? "bg-[#2d1d1e] text-white" : "text-[#6a5555] hover:bg-[#fff8e5]"}`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {message && <p role="status" className="mt-5 rounded-xl bg-[#e7f4e3] px-4 py-3 text-sm font-semibold text-[#355b31]">{message}</p>}
        {error && <p role="alert" className="mt-5 rounded-xl bg-[#f9e1dc] px-4 py-3 text-sm font-semibold text-[#8b3830]">{error}</p>}

        {activeTab === "catalog" && (
          <section className="mt-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Catálogo da loja</p>
              <h2 className="mt-2 text-3xl font-semibold">Categorias e produtos</h2>
              <p className="mt-2 text-[#6a5555]">Veja os itens disponíveis na loja.</p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Todas", ...categories].map((category) => (
                <button
                  type="button"
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold ${selectedCategory === category ? "border-[#2d1d1e] bg-[#2d1d1e] text-white" : "border-[#eadbb1] bg-white text-[#4c3b3d]"}`}
                >
                  {category}
                </button>
              ))}
            </div>
            {products.length === 0 ? (
              <p className="mt-6 rounded-2xl border border-dashed border-[#eadbb1] bg-white p-6 text-sm text-[#6a5555]">Ainda não há produtos disponíveis.</p>
            ) : filteredProducts.length === 0 ? (
              <p className="mt-6 rounded-2xl border border-dashed border-[#eadbb1] bg-white p-6 text-sm text-[#6a5555]">Não há produtos nesta categoria no momento.</p>
            ) : (
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product) => (
                  <article key={product.id} className="overflow-hidden rounded-[24px] border border-[#eadbb1] bg-white shadow-sm">
                    <Link href={`/produtos/${product.id}`} className="flex h-48 items-center justify-center bg-[#fff8e5] p-6">
                      <Image src={product.imageUrl || "/logo-paty-flores.svg"} alt={product.name} width={480} height={240} unoptimized className="max-h-full max-w-full object-contain" />
                    </Link>
                    <div className="p-5">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a47a16]">{product.category}</p>
                      <Link href={`/produtos/${product.id}`} className="mt-2 block text-lg font-semibold hover:text-[#a47a16]">{product.name}</Link>
                      <p className="mt-2 line-clamp-2 min-h-12 text-sm leading-6 text-[#6a5555]">{product.description}</p>
                      <div className="mt-4 flex items-center justify-between gap-2">
                        <strong>{price(product.price)}</strong>
                        <Link href={`/produtos/${product.id}`} className="rounded-full bg-[#2d1d1e] px-4 py-2 text-xs font-bold text-white">Ver produto</Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "profile" && (
          <section className="mt-8 max-w-2xl rounded-[24px] border border-[#eadbb1] bg-white p-6">
            <h2 className="text-2xl font-semibold">Editar perfil</h2>
            <p className="mt-2 text-sm text-[#6a5555]">Atualize seus dados e confirme o WhatsApp para habilitar a recuperação de senha por esse canal.</p>
            <form onSubmit={saveProfile} className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">Nome completo
                <input required minLength={2} value={profileForm.name} onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 outline-none focus:border-[#c69d2f]" />
              </label>
              <label className="block text-sm font-semibold">E-mail
                <input required type="email" value={profileForm.email} onChange={(event) => setProfileForm((current) => ({ ...current, email: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 outline-none focus:border-[#c69d2f]" />
              </label>
              <label className="block text-sm font-semibold">WhatsApp com DDD
                <input type="tel" value={profileForm.whatsappNumber} onChange={(event) => setProfileForm((current) => ({ ...current, whatsappNumber: event.target.value }))} placeholder="+55 21 99999-9999" className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 outline-none focus:border-[#c69d2f]" />
              </label>
              <label className="flex items-start gap-3 rounded-xl border border-[#eadbb1] p-4 text-sm">
                <input type="checkbox" checked={profileForm.priceAlertsOptIn} onChange={(event) => setProfileForm((current) => ({ ...current, priceAlertsOptIn: event.target.checked }))} className="mt-1 h-4 w-4 accent-[#8d6f1d]" />
                <span>Quero receber por e-mail avisos de mudanças de preço nos produtos.</span>
              </label>
              <button disabled={saving} className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? "Salvando..." : "Salvar perfil"}</button>
            </form>
            <div className="mt-6 border-t border-[#eadbb1] pt-5">
              <p className="text-sm font-semibold">WhatsApp {session?.whatsappVerified ? "verificado" : "ainda não verificado"}</p>
              {!session?.whatsappVerified && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {!whatsappCodeRequested ? (
                    <button type="button" onClick={() => void requestWhatsappVerification()} className="rounded-full border border-[#d9c074] px-4 py-2 text-sm font-semibold">Enviar código de verificação</button>
                  ) : (
                    <>
                      <input inputMode="numeric" maxLength={6} value={whatsappCode} onChange={(event) => setWhatsappCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Código de 6 dígitos" className="rounded-xl border border-[#eadbb1] px-4 py-2" />
                      <button type="button" disabled={whatsappCode.length !== 6} onClick={() => void confirmWhatsappVerification()} className="rounded-full bg-[#2d1d1e] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirmar código</button>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === "addresses" && (
          <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_1fr]">
            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-2xl font-semibold">Adicionar endereço de entrega</h2>
              <form onSubmit={addAddress} className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold">Identificação
                  <input required minLength={2} value={addressForm.label} onChange={(event) => setAddressForm((current) => ({ ...current, label: event.target.value }))} placeholder="Casa, trabalho..." className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Destinatário
                  <input required minLength={2} value={addressForm.recipientName} onChange={(event) => setAddressForm((current) => ({ ...current, recipientName: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">Rua
                  <input required minLength={3} value={addressForm.street} onChange={(event) => setAddressForm((current) => ({ ...current, street: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Número
                  <input required value={addressForm.number} onChange={(event) => setAddressForm((current) => ({ ...current, number: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Complemento
                  <input value={addressForm.complement ?? ""} onChange={(event) => setAddressForm((current) => ({ ...current, complement: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Bairro
                  <input required minLength={2} value={addressForm.neighborhood} onChange={(event) => setAddressForm((current) => ({ ...current, neighborhood: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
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
                    value={addressForm.postalCode}
                    onChange={(event) => {
                      const postalCode = event.target.value.replace(/\D/g, "").slice(0, 8);
                      setAddressForm((current) => ({ ...current, postalCode: postalCode.replace(/^(\d{5})(\d{3})$/, "$1-$2") }));
                      setCepStatus("idle");
                      setCepMessage("");
                    }}
                    onBlur={(event) => void validatePostalCode(event.target.value)}
                    placeholder="00000-000"
                    className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3"
                  />
                  {cepMessage && (
                    <span className={`mt-2 block text-xs ${cepStatus === "valid" ? "text-[#355b31]" : cepStatus === "loading" ? "text-[#6a5555]" : "text-[#9b3b32]"}`} role="status">
                      {cepMessage}
                    </span>
                  )}
                </label>
                <label className="text-sm font-semibold sm:col-span-2">Mensagem para o destinatário (opcional)
                  <textarea
                    maxLength={500}
                    rows={3}
                    value={addressForm.recipientMessage ?? ""}
                    onChange={(event) => setAddressForm((current) => ({ ...current, recipientMessage: event.target.value }))}
                    placeholder="Escreva uma mensagem para acompanhar o presente..."
                    className="mt-2 w-full resize-y rounded-xl border border-[#eadbb1] px-4 py-3"
                  />
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#eadbb1] p-4 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={addressForm.anonymousGift ?? false}
                    onChange={(event) => setAddressForm((current) => ({ ...current, anonymousGift: event.target.checked }))}
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    <strong className="block">Enviar pedido anonimamente</strong>
                    <span className="mt-1 block font-normal text-[#6a5555]">Não informar o nome do comprador ao destinatário.</span>
                  </span>
                </label>
                <p className="text-xs text-[#6a5555] sm:col-span-2">Essas preferências serão aplicadas aos pedidos enviados para este endereço.</p>
                <button disabled={saving} className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2">{saving ? "Salvando..." : "Adicionar endereço"}</button>
              </form>
            </div>
            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-2xl font-semibold">Meus endereços</h2>
              <div className="mt-5 space-y-3">
                {addresses.length === 0 ? <p className="rounded-2xl bg-[#fff8e5] p-4 text-sm text-[#6a5555]">Nenhum endereço salvo.</p> : addresses.map((address) => (
                  <article key={address.id} className="flex justify-between gap-4 rounded-2xl border border-[#eadbb1] p-4">
                    <div>
                      <strong>{address.label} · {address.recipientName}</strong>
                      <p className="mt-1 text-sm text-[#6a5555]">{address.street}, {address.number}{address.complement ? `, ${address.complement}` : ""}<br />{address.neighborhood}, {address.city}<br />CEP {address.postalCode}</p>
                      {address.deliveryRate
                        ? <p className="mt-2 text-sm font-semibold text-[#355b31]">Entrega: {price(address.deliveryRate.fee)} · Taxa por {address.deliveryRate.method === "street" ? "rua" : "bairro"} ({address.deliveryRate.location})</p>
                        : <p className="mt-2 text-sm text-[#9b3b32]">{address.deliveryUnavailable ?? "Taxa de entrega não cadastrada."}</p>}
                      {address.recipientMessage && <p className="mt-2 text-sm text-[#6a5555]"><strong>Mensagem:</strong> {address.recipientMessage}</p>}
                      {address.anonymousGift && <p className="mt-1 text-xs font-semibold text-[#8d6f1d]">Pedido anônimo</p>}
                    </div>
                    <button type="button" onClick={() => removeAddress(address.id)} className="shrink-0 text-sm font-semibold text-[#9b3b32]">Remover</button>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeTab === "payments" && (
          <section className="mt-8 max-w-3xl rounded-[24px] border border-[#eadbb1] bg-white p-6">
            <h2 className="text-2xl font-semibold">Formas de pagamento</h2>
            <p className="mt-2 text-sm leading-6 text-[#6a5555]">Escolha quais opções você prefere usar no checkout. Não armazenamos números de cartão ou dados bancários.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {paymentOptions.map((option) => {
                const checked = paymentMethods.includes(option.value);
                return (
                  <label key={option.value} className={`cursor-pointer rounded-2xl border p-4 transition ${checked ? "border-[#c69d2f] bg-[#fff8e5]" : "border-[#eadbb1] bg-white"}`}>
                    <span className="flex items-center gap-3"><input type="checkbox" checked={checked} onChange={() => setPaymentMethods((current) => checked ? current.filter((method) => method !== option.value) : [...current, option.value])} className="h-4 w-4 accent-[#8d6f1d]" /><strong>{option.label}</strong></span>
                    <span className="mt-2 block text-xs text-[#6a5555]">{option.description}</span>
                  </label>
                );
              })}
            </div>
            <button type="button" disabled={saving} onClick={() => void persistProfile("Formas de pagamento atualizadas.")} className="mt-5 rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? "Salvando..." : "Salvar formas de pagamento"}</button>
          </section>
        )}

        {activeTab === "orders" && (
          <section className="mt-8 rounded-[24px] border border-[#eadbb1] bg-white p-6">
            <h2 className="text-2xl font-semibold">Meus pedidos</h2>
            <div className="mt-5 space-y-3">
              {orders.length === 0 ? <p className="rounded-2xl bg-[#fff8e5] p-4 text-sm text-[#6a5555]">Você ainda não fez pedidos.</p> : orders.map((order) => (
                <Link key={order.id} href={`/pedido/${order.id}`} className="block rounded-2xl border border-[#eadbb1] p-4 transition hover:border-[#c69d2f]">
                  <div className="flex justify-between gap-4"><strong>Pedido #{order.id.slice(-8)}</strong><span className="text-sm font-bold text-[#8d6f1d]">{order.status}</span></div>
                  <p className="mt-2 text-sm text-[#6a5555]">{order.items.reduce((total, item) => total + item.quantity, 0)} itens · R$ {Number(order.total).toFixed(2).replace(".", ",")} · {new Date(order.createdAt).toLocaleDateString("pt-BR")}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
