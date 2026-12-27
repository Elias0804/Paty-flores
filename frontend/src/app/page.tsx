"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { addToCart, API_URL, cartCount, cartSubtotal, getCart, price, type CartItem, type Product } from "../lib/store";
import { DEFAULT_STOREFRONT_SETTINGS, getWhatsAppNumber, type StorefrontSettings } from "../lib/storefront";

const categoryAccents = [
  "from-[#dff3d4] via-[#edf8e6] to-[#f5f8ef]",
  "from-[#fce6b2] via-[#fff2d0] to-[#fefcf5]",
  "from-[#f7d9d0] via-[#fff0ef] to-[#fffaf8]",
  "from-[#f5e7bc] via-[#fff7da] to-[#fffdf8]",
  "from-[#d8f0df] via-[#edfdf4] to-[#f9fff9]",
  "from-[#f3d9e7] via-[#fff3f8] to-[#fffafc]",
];

type StoreCategory = {
  id: string;
  name: string;
  imageUrl?: string | null;
};

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [message, setMessage] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [storefrontSettings, setStorefrontSettings] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);

  useEffect(() => {
    const updateUser = () => {
      try {
        const storedUser = JSON.parse(localStorage.getItem("paty_user") ?? "null") as { name?: string; role?: string } | null;
        setUser(storedUser?.name && storedUser.role ? { name: storedUser.name, role: storedUser.role } : null);
      } catch {
        setUser(null);
      }
    };
    const updateCart = () => setCartItems(getCart());
    const loadStorefrontSettings = async () => {
      try {
        const response = await fetch(`${API_URL}/api/storefront`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Não foi possível carregar as configurações da loja.");
        setStorefrontSettings(result);
      } catch (error) {
        setSettingsError(error instanceof Error ? error.message : "Não foi possível carregar as configurações da loja.");
      }
    };
    const loadCatalog = async () => {
      try {
        const [productsResponse, categoriesResponse] = await Promise.all([
          fetch(`${API_URL}/api/products`),
          fetch(`${API_URL}/api/categories`),
        ]);
        if (!productsResponse.ok || !categoriesResponse.ok) {
          throw new Error("Não foi possível carregar o catálogo. Tente novamente.");
        }
        const [productData, categoryData] = await Promise.all([
          productsResponse.json() as Promise<Product[]>,
          categoriesResponse.json() as Promise<Array<string | { id?: string; name: string; imageUrl?: string | null }>>,
        ]);
        setProducts(productData);
        setCategories(categoryData.map((category) => typeof category === "string"
          ? { id: `category-${category}`, name: category }
          : { id: category.id ?? `category-${category.name}`, name: category.name, imageUrl: category.imageUrl }));
      } catch (error) {
        setCatalogError(error instanceof Error ? error.message : "Não foi possível carregar o catálogo.");
      } finally {
        setCatalogLoading(false);
      }
    };
    updateUser();
    updateCart();
    void loadCatalog();
    void loadStorefrontSettings();
    window.addEventListener("auth-updated", updateUser);
    window.addEventListener("storage", updateUser);
    window.addEventListener("cart-updated", updateCart);
    return () => {
      window.removeEventListener("auth-updated", updateUser);
      window.removeEventListener("storage", updateUser);
      window.removeEventListener("cart-updated", updateCart);
    };
  }, []);

  const storefrontStyle = {
    "--store-background": storefrontSettings.colors.background,
    "--store-primary": storefrontSettings.colors.primary,
    "--store-accent": storefrontSettings.colors.accent,
    "--store-accent-soft": storefrontSettings.colors.accentSoft,
  } as CSSProperties;
  const whatsappNumber = getWhatsAppNumber(storefrontSettings.whatsappPhone);
  const whatsappLink = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent("Olá! Gostaria de saber mais sobre os produtos da Paty Flores.")}`
    : null;

  function addProductToCart(product: Product) {
    if (!user || user.role !== "CUSTOMER") {
      router.push("/login");
      return;
    }
    if (product.stock < 1) return;
    addToCart(product);
    setMessage(`${product.name} foi adicionado ao carrinho.`);
  }

  function logout() {
    localStorage.removeItem("paty_token");
    localStorage.removeItem("paty_user");
    setUser(null);
    window.dispatchEvent(new Event("auth-updated"));
    router.push("/login");
  }

  return (
    <div className="storefront min-h-screen bg-[#f7f4f0] text-[#2d1d1e]" style={storefrontStyle}>
      <div className="botanical-bg" aria-hidden="true" />
      {storefrontSettings.announcement && (
        <p className="bg-[#2d1d1e] px-4 py-2 text-center text-sm font-semibold text-white">{storefrontSettings.announcement}</p>
      )}

      <header className="relative z-10 mx-auto w-full max-w-7xl px-4 py-5 md:px-8">
        <div className="rounded-full border border-[#e5d9b1] bg-[rgba(255,252,247,0.9)] px-4 shadow-[0_10px_30px_rgba(93,73,43,0.08)] backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4 py-3">
            <div className="flex items-center gap-3">
              <div className="brand-mark-header" aria-label="Paty Flores logo">
                <div className="brand-mark-header__outer" />
                <div className="brand-mark-header__inner">
                  <span className="brand-mark-header__letter">P</span>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-[#8a6a2d]">
                  {storefrontSettings.brandName}
                </p>
                <p className="text-sm font-medium text-[#4a2d2f]">{storefrontSettings.brandDescription}</p>
              </div>
            </div>

            <nav className="hidden items-center gap-7 text-sm font-medium text-[#513d3d] md:flex">
              <a href="#colecoes" className="transition hover:text-[#2d1d1e]">
                Coleções
              </a>
              <a href="#ofertas" className="transition hover:text-[#2d1d1e]">
                Ofertas
              </a>
              <a href="#cuidar" className="transition hover:text-[#2d1d1e]">
                Cuidados
              </a>
              <a href="#pagamento" className="transition hover:text-[#2d1d1e]">
                Pagamento
              </a>
            </nav>

            <div className="flex items-center gap-2 sm:gap-3">
              <Link href={user ? "/conta" : "/login"} className="hidden rounded-full border border-[#e5d9b1] bg-white px-4 py-2 text-sm font-semibold text-[#2d1d1e] md:inline-flex">
                {user ? `Olá, ${user.name.split(" ")[0]}` : "Entrar"}
              </Link>
              {user && (
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sair da conta e entrar com outra"
                  title="Sair da conta e entrar com outra"
                  className="rounded-full border border-[#e5d9b1] bg-white px-3 py-2 text-sm font-semibold text-[#2d1d1e]"
                >
                  Sair
                </button>
              )}
              {user?.role === "ADMIN" && <Link href="/admin" className="hidden rounded-full bg-[#f3d77d] px-4 py-2 text-sm font-semibold text-[#2d1d1e] md:inline-flex">Gerenciar loja</Link>}
              <Link href="/carrinho" className="inline-flex items-center gap-2 rounded-full bg-[#2d1d1e] px-4 py-2 text-sm font-semibold text-[#fffaf5] transition hover:bg-[#4b2a2d]">
                Carrinho
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f3d77d] text-xs font-bold text-[#2d1d1e]">
                  {cartCount(cartItems)}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 md:px-8">
        <section className="grid gap-10 pb-14 pt-2 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-12 lg:pt-8">
          <div>
            <div className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.24em] text-[#7b651d]">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#e3b82e]" />
              {storefrontSettings.heroEyebrow}
            </div>

            <h1 className="max-w-xl text-5xl font-semibold leading-[0.95] tracking-[-0.07em] text-[#241819] md:text-6xl">
              {storefrontSettings.heroTitle}
              <span className="block text-[#c79f31]">{storefrontSettings.heroHighlight}</span>
            </h1>

            <p className="mt-6 max-w-lg text-lg leading-8 text-[#5a4445]">
              {storefrontSettings.heroDescription}
            </p>

            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Link
                href="#ofertas"
                className="rounded-full bg-[#e0b63b] px-6 py-3 text-center text-sm font-semibold text-[#1a0f10] shadow-[0_12px_24px_rgba(224,182,59,0.28)] transition hover:bg-[#d2a225]"
              >
                {user?.role === "ADMIN" ? "Ver loja como cliente" : storefrontSettings.heroPrimaryButton}
              </Link>
              {user?.role === "ADMIN" ? (
                <Link href="/admin" className="rounded-full border border-[#d9c074] bg-white px-6 py-3 text-center text-sm font-semibold text-[#2d1d1e] transition hover:border-[#8b6f20] hover:text-[#8b6f20]">
                  {storefrontSettings.heroSecondaryButton}
                </Link>
              ) : (
                <Link href="/conta" className="rounded-full border border-[#d9c074] bg-white px-6 py-3 text-center text-sm font-semibold text-[#2d1d1e] transition hover:border-[#8b6f20] hover:text-[#8b6f20]">
                  {storefrontSettings.heroSecondaryButton}
                </Link>
              )}
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-[#b8d7b3] bg-[#f0f8ed] px-6 py-3 text-center text-sm font-semibold text-[#315d36] transition hover:bg-[#e2f1de]"
                >
                  Fale pelo WhatsApp
                </a>
              )}
            </div>

            {message && <p role="status" className="mt-4 rounded-xl bg-[#e7f4e3] px-4 py-3 text-sm font-semibold text-[#355b31]">{message}</p>}
            {catalogError && <p role="alert" className="mt-4 rounded-xl bg-[#f9e1dc] px-4 py-3 text-sm font-semibold text-[#8b3830]">{catalogError}</p>}
            {settingsError && <p role="alert" className="mt-4 rounded-xl bg-[#f9e1dc] px-4 py-3 text-sm font-semibold text-[#8b3830]">{settingsError}</p>}

            <div className="mt-8 flex flex-wrap gap-3">
              {[
                "Entrega por bairro ou rua",
                "Pagamento por cartão",
                user ? "Conta conectada" : "Área do cliente",
                "Frete definido pela loja",
              ].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-[#efdca8] bg-[#fffdf8] px-3 py-1.5 text-xs font-medium text-[#5a4445]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="relative flex items-center justify-center">
            <Image
              alt={storefrontSettings.brandName}
              src={storefrontSettings.heroImageUrl || "/logo-paty-flores.svg"}
              width={720}
              height={480}
              unoptimized
              className="h-auto w-full max-w-[720px] drop-shadow-[0_25px_35px_rgba(77,47,26,0.18)]"
            />
          </div>
        </section>

        <section className="mb-14 grid gap-4 md:grid-cols-3">
          {[
            { label: storefrontSettings.deliveryFeatureLabel, value: storefrontSettings.deliveryFeatureValue },
            { label: storefrontSettings.paymentFeatureLabel, value: storefrontSettings.paymentFeatureValue },
            { label: storefrontSettings.supportFeatureLabel, value: storefrontSettings.supportFeatureValue },
          ].map((item) => (
            <div key={item.label} className="rounded-[1.5rem] border border-[#eadbb0] bg-white p-5 text-center shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8a6a2d]">{item.label}</p>
              <p className="mt-2 text-lg font-semibold text-[#2d1d1e]">{item.value}</p>
            </div>
          ))}
        </section>

        <section id="colecoes" className="mb-14">
          <div className="mb-7 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#8d6b24]">
                {storefrontSettings.categoryEyebrow}
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-[#201617]">
                {storefrontSettings.categoryTitle}
              </h2>
            </div>
            <Link href="#ofertas" className="hidden text-sm font-semibold text-[#8b6f20] md:inline-flex">
              Ver todas →
            </Link>
          </div>

          {catalogLoading ? (
            <p className="rounded-2xl bg-white p-5 text-sm text-[#6a5555]">Carregando categorias...</p>
          ) : categories.length === 0 ? (
            <p className="rounded-2xl bg-white p-5 text-sm text-[#6a5555]">As categorias aparecerão aqui assim que forem cadastradas.</p>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {categories.map((category, index) => {
                const categoryProducts = products.filter((product) => product.category === category.name);
                return (
                  <Link key={category.id} href={`/produtos?categoria=${encodeURIComponent(category.name)}`} className="rounded-[1.8rem] border border-[#ecdca6] bg-white p-5 shadow-[0_18px_40px_rgba(122,101,44,0.06)] transition hover:-translate-y-1">
                    {category.imageUrl ? (
                      <Image src={category.imageUrl} alt={category.name} width={600} height={144} unoptimized className="h-36 w-full rounded-[1.3rem] object-cover" />
                    ) : (
                      <div className={`h-36 rounded-[1.3rem] bg-gradient-to-br ${categoryAccents[index % categoryAccents.length]}`} />
                    )}
                    <div className="mt-5">
                      <h3 className="text-xl font-semibold text-[#201617]">{category.name}</h3>
                      <p className="mt-3 text-base leading-7 text-[#5f4a49]">
                        {categoryProducts.length} {categoryProducts.length === 1 ? "produto disponível" : "produtos disponíveis"}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section id="ofertas" className="mb-14">
          <div className="mb-7 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#8d6b24]">
                {storefrontSettings.productsEyebrow}
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-[#201617]">
                {storefrontSettings.productsTitle}
              </h2>
            </div>
            {user?.role === "ADMIN" ? (
              <Link href="/admin" className="hidden text-sm font-semibold text-[#8b6f20] md:inline-flex">Gerenciar catálogo →</Link>
            ) : (
              <Link href="/produtos" className="hidden text-sm font-semibold text-[#8b6f20] md:inline-flex">Ver coleção completa →</Link>
            )}
          </div>

          {catalogLoading ? (
            <p className="rounded-2xl bg-white p-5 text-sm text-[#6a5555]">Carregando produtos...</p>
          ) : products.length === 0 ? (
            <p className="rounded-2xl bg-white p-5 text-sm text-[#6a5555]">Ainda não há produtos cadastrados na loja.</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {products.map((product, index) => (
                <article key={product.id} className="overflow-hidden rounded-[1.8rem] border border-[#eadcb1] bg-white shadow-[0_18px_36px_rgba(78,63,36,0.06)]">
                  <Link href={`/produtos/${product.id}`} className={`flex h-52 items-center justify-center bg-gradient-to-br ${categoryAccents[index % categoryAccents.length]} p-6`}>
                    <Image src={product.imageUrl || "/logo-paty-flores.svg"} alt={product.name} width={480} height={320} unoptimized className="max-h-full max-w-full object-contain" />
                  </Link>
                  <div className="p-5">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <span className="rounded-full bg-[#f5e7aa] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#785f16]">
                        {product.stock > 0 ? `${product.stock} em estoque` : "Indisponível"}
                      </span>
                      <span className="text-lg font-bold text-[#2d1d1e]">{price(product.price)}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#201617]">{product.name}</h3>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#8a6a2d]">{product.category}</p>
                    <p className="mt-2 line-clamp-2 min-h-12 text-sm leading-6 text-[#5f4a49]">{product.description}</p>
                    {user?.role === "ADMIN" ? (
                      <Link href="/admin" className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-[#f3d77d] px-4 py-3 text-sm font-semibold text-[#2d1d1e] transition hover:bg-[#e2ba4f]">
                        Editar preço ou estoque
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={product.stock < 1}
                        onClick={() => addProductToCart(product)}
                        className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-[#2d1d1e] px-4 py-3 text-sm font-semibold text-[#fffaf5] transition hover:bg-[#4b2a2d] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {product.stock < 1 ? "Indisponível" : user ? "Adicionar ao carrinho" : "Entrar para comprar"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="cuidar" className="mb-14 rounded-[2rem] border border-[#eadcb1] bg-[#fffdf8] p-6 shadow-[0_18px_36px_rgba(87,63,30,0.06)] md:p-8">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#8d6b24]">
                {storefrontSettings.careEyebrow}
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-[#201617]">
                {storefrontSettings.careTitle}
              </h2>
            </div>

            <div className="space-y-4">
              {storefrontSettings.careTips.map((tip) => {
                const linkedProduct = products.find((product) => product.id === tip.productId);
                return (
                  <div key={tip.id} className="flex items-start gap-3 rounded-2xl border border-[#efdca8] bg-white p-4">
                    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f5e7aa] text-sm font-bold text-[#6d5118]">
                      ✓
                    </span>
                    <div>
                      <p className="text-base leading-7 text-[#5f4a49]">{tip.text}</p>
                      {linkedProduct && (
                        <Link href={`/produtos/${linkedProduct.id}`} className="mt-2 inline-flex text-sm font-semibold text-[#8b6f20] hover:underline">
                          Ver {linkedProduct.name}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="pagamento" className="grid gap-6 pb-16 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[2rem] border border-[#eadcb1] bg-[#fffdf9] p-6 shadow-[0_18px_36px_rgba(87,63,30,0.06)]">
            <div className="mb-6 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#8d6b24]">
                  {storefrontSettings.accountEyebrow}
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#201617]">
                  {user ? `Olá, ${user.name.split(" ")[0]}` : storefrontSettings.accountTitle}
                </h2>
              </div>
              <span className="rounded-full bg-[#f4e6a5] px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-[#6c5518]">
                {user?.role === "ADMIN" ? "Admin" : user ? "Cliente" : "Visitante"}
              </span>
            </div>
            <p className="text-sm leading-6 text-[#5f4a49]">
              {user?.role === "ADMIN"
                ? "Gerencie preços, categorias, estoque e novos produtos para manter a vitrine atualizada."
                : user
                  ? "Edite seu perfil, salve endereços de entrega, escolha pagamentos e acompanhe seus pedidos."
                  : "Entre para acompanhar seus pedidos e salvar seus dados; você escolhe o que deseja comprar."}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {user?.role === "ADMIN" ? (
                <Link href="/admin" className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4b2a2d]">
                  Gerenciar loja
                </Link>
              ) : user ? (
                <Link href="/conta" className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4b2a2d]">
                  Minha conta e perfil
                </Link>
              ) : (
                <>
                  <Link href="/login" className="rounded-full bg-[#e0b63b] px-5 py-3 text-sm font-semibold text-[#1a0f10] transition hover:bg-[#d2a225]">
                    Entrar na conta
                  </Link>
                  <Link href="/cadastro" className="rounded-full border border-[#d9c074] bg-white px-5 py-3 text-sm font-semibold text-[#2d1d1e] transition hover:border-[#8b6f20] hover:text-[#8b6f20]">
                    Criar conta
                  </Link>
                </>
              )}
            </div>
          </div>

          <aside className="rounded-[2rem] border border-[#eadcb1] bg-[#2a1d1f] p-6 text-[#f9f2ee] shadow-[0_18px_36px_rgba(52,31,29,0.12)]">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#e5d36d]">
                  {storefrontSettings.cartEyebrow}
                </p>
                <h3 className="mt-2 text-2xl font-semibold">{storefrontSettings.cartTitle}</h3>
              </div>
              <span className="rounded-full bg-[#f3d77d] px-3 py-1 text-xs font-bold text-[#2d1d1e]">
                {cartCount(cartItems)} {cartCount(cartItems) === 1 ? "item" : "itens"}
              </span>
            </div>

            {cartItems.length === 0 ? (
              <p className="rounded-2xl border border-[#4d3639] bg-[#382427] p-4 text-sm text-[#eadfdb]">Seu carrinho está vazio. Explore as categorias para encontrar algo especial.</p>
            ) : (
              <div className="space-y-4">
                {cartItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-2xl border border-[#4d3639] bg-[#382427] p-3">
                  <div>
                    <p className="font-medium text-[#f7f0ed]">{item.name}</p>
                    <p className="text-sm text-[#d9bfb9]">Qtd: {item.quantity}</p>
                  </div>
                    <p className="font-semibold text-[#f7f0ed]">{price(Number(item.price) * item.quantity)}</p>
                  </div>
                ))}
              </div>
            )}

            {cartItems.length > 0 && <div className="mt-6 space-y-3 border-t border-[#4d3639] pt-4 text-sm text-[#f2e8e5]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{price(cartSubtotal(cartItems))}</span>
              </div>
              <div className="flex justify-between">
                <span>Taxa de entrega</span>
                <span>Calculada pelo bairro no checkout</span>
              </div>
            </div>}

            <div className="mt-6">
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-[#e5d36d]">
                {storefrontSettings.paymentTitle}
              </p>
              <div className="flex gap-2">
                {['Visa', 'Mastercard', 'Pix'].map((method) => (
                  <span key={method} className="rounded-full border border-[#5d4044] bg-[#382427] px-3 py-1.5 text-xs font-medium text-[#f8efed]">
                    {method}
                  </span>
                ))}
              </div>
            </div>

            <Link href={cartItems.length > 0 ? "/checkout" : "#colecoes"} className="mt-6 block w-full rounded-full bg-[#f3d77d] px-5 py-3 text-center text-sm font-bold text-[#2d1d1e] transition hover:bg-[#e2ba4f]">
              {cartItems.length > 0 ? "Finalizar compra" : "Ver categorias"}
            </Link>
          </aside>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-col justify-between gap-4 border-t border-[#ead7a7] px-4 py-8 text-sm text-[#664f4f] md:flex-row md:items-center md:px-8">
        <div>
          <p>{storefrontSettings.footerText}</p>
          <p className="mt-2">{storefrontSettings.storeAddress}{storefrontSettings.storeAddressReference ? ` · ${storefrontSettings.storeAddressReference}` : ""}</p>
          <p className="mt-1">CNPJ {storefrontSettings.companyCnpj} · {storefrontSettings.storeHours}</p>
          {storefrontSettings.mapsUrl && <a href={storefrontSettings.mapsUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block font-semibold underline">Ver localização</a>}
        </div>
        <div className="flex flex-wrap gap-5">
          <a href="#colecoes" className="transition hover:text-[#2d1d1e]">Coleções</a>
          <a href="#ofertas" className="transition hover:text-[#2d1d1e]">Ofertas</a>
          <a href="#pagamento" className="transition hover:text-[#2d1d1e]">Pagamento</a>
          <a href="#cuidar" className="transition hover:text-[#2d1d1e]">Cuidados</a>
        </div>
      </footer>
    </div>
  );
}
