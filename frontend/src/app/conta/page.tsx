"use client";

import Link from "next/link";
import { FormEvent, startTransition, useEffect, useMemo, useState } from "react";
import StoreHeader from "../../components/StoreHeader";
import { API_URL, price, type Product } from "../../lib/store";

type Session = { id: string; name: string; email: string; role: string };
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
};
type Order = {
  id: string;
  status: string;
  total: number | string;
  createdAt: string;
  items: { name: string; quantity: number }[];
};
type Tab = "catalog" | "profile" | "addresses" | "payments" | "orders";
type PaymentMethod = "PIX" | "CARD" | "BOLETO";
type AddressForm = Omit<Address, "id">;

const paymentOptions: { value: PaymentMethod; label: string; description: string }[] = [
  { value: "PIX", label: "Pix", description: "Pagamento rápido por Pix" },
  { value: "CARD", label: "Cartão", description: "Cartão de crédito ou débito" },
  { value: "BOLETO", label: "Boleto", description: "Pagamento por boleto bancário" },
];

const emptyAddress: AddressForm = {
  label: "Casa",
  recipientName: "",
  street: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
  postalCode: "",
};

const tabs: { id: Tab; label: string }[] = [
  { id: "catalog", label: "Loja e categorias" },
  { id: "profile", label: "Meu perfil" },
  { id: "addresses", label: "Endereços" },
  { id: "payments", label: "Formas de pagamento" },
  { id: "orders", label: "Meus pedidos" },
];

export default function AccountPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("catalog");
  const [selectedCategory, setSelectedCategory] = useState("Todas");
  const [profileForm, setProfileForm] = useState({ name: "", email: "" });
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddress);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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
        setProfileForm({ name: user.name, email: user.email });
        setPaymentMethods(user.paymentMethods ?? []);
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
      setSession(result.user);
      setProfileForm({ name: result.user.name, email: result.user.email });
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

  async function addAddress(event: FormEvent) {
    event.preventDefault();
    const token = localStorage.getItem("paty_token");
    if (!token) return;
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
      setAddresses((current) => [result.address, ...current]);
      setAddressForm(emptyAddress);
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
            <button onClick={logout} className="rounded-full border border-[#d9c074] px-4 py-2 text-sm font-bold">Sair</button>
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
                      <img src={product.imageUrl || "/logo-paty-flores.svg"} alt={product.name} className="max-h-full max-w-full object-contain" />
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
            <p className="mt-2 text-sm text-[#6a5555]">Atualize o nome e o e-mail associados à sua conta.</p>
            <form onSubmit={saveProfile} className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">Nome completo
                <input required minLength={2} value={profileForm.name} onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 outline-none focus:border-[#c69d2f]" />
              </label>
              <label className="block text-sm font-semibold">E-mail
                <input required type="email" value={profileForm.email} onChange={(event) => setProfileForm((current) => ({ ...current, email: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 outline-none focus:border-[#c69d2f]" />
              </label>
              <button disabled={saving} className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? "Salvando..." : "Salvar perfil"}</button>
            </form>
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
                  <input required minLength={2} value={addressForm.city} onChange={(event) => setAddressForm((current) => ({ ...current, city: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <label className="text-sm font-semibold">Estado
                  <input required minLength={2} maxLength={2} value={addressForm.state} onChange={(event) => setAddressForm((current) => ({ ...current, state: event.target.value.toUpperCase() }))} placeholder="SP" className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3 uppercase" />
                </label>
                <label className="text-sm font-semibold">CEP
                  <input required minLength={5} value={addressForm.postalCode} onChange={(event) => setAddressForm((current) => ({ ...current, postalCode: event.target.value }))} className="mt-2 w-full rounded-xl border border-[#eadbb1] px-4 py-3" />
                </label>
                <button disabled={saving} className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-bold text-white disabled:opacity-60 sm:col-span-2">{saving ? "Salvando..." : "Adicionar endereço"}</button>
              </form>
            </div>
            <div className="rounded-[24px] border border-[#eadbb1] bg-white p-6">
              <h2 className="text-2xl font-semibold">Meus endereços</h2>
              <div className="mt-5 space-y-3">
                {addresses.length === 0 ? <p className="rounded-2xl bg-[#fff8e5] p-4 text-sm text-[#6a5555]">Nenhum endereço salvo.</p> : addresses.map((address) => (
                  <article key={address.id} className="flex justify-between gap-4 rounded-2xl border border-[#eadbb1] p-4">
                    <div><strong>{address.label} · {address.recipientName}</strong><p className="mt-1 text-sm text-[#6a5555]">{address.street}, {address.number}{address.complement ? `, ${address.complement}` : ""}<br />{address.neighborhood}, {address.city} - {address.state}<br />CEP {address.postalCode}</p></div>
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
