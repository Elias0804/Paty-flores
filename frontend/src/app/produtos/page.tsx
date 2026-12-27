"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import StoreHeader from "../../components/StoreHeader";
import { API_URL, addToCart, price, type Product } from "../../lib/store";

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get("categoria");
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const category = selectedCategory ?? requestedCategory ?? "Todas";

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/products`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Não foi possível carregar os produtos. Tente novamente.");
        const result = await response.json() as Product[];
        if (!Array.isArray(result)) throw new Error("A resposta do catálogo está inválida.");
        return result;
      })
      .then((result) => {
        setProducts(result);
        setError("");
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar os produtos.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const categories = ["Todas", ...Array.from(new Set(products.map((product) => product.category)))];
  const filtered = products.filter((product) =>
    (category === "Todas"
      || product.category === category
      || category === "Arranjos" && product.category === "Arranjo")
    && `${product.name} ${product.description}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-[#f7f4f0] text-[#2d1d1e]">
      <StoreHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 md:px-8">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#8d6f1d]">Loja online</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em]">Escolha algo especial</h1>
            <p className="mt-3 max-w-xl text-[#6a5555]">Flores, plantas, vasos e presentes preparados com carinho para cada momento.</p>
          </div>
          <Link href="/carrinho" className="text-sm font-bold text-[#8d6f1d]">Ver meu carrinho →</Link>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar produto"
            className="w-full rounded-2xl border border-[#eadbb1] bg-white px-4 py-3 outline-none focus:border-[#c69d2f]"
          />
          <select
            value={category}
            onChange={(event) => setSelectedCategory(event.target.value)}
            className="rounded-2xl border border-[#eadbb1] bg-white px-4 py-3 outline-none"
            aria-label="Filtrar por categoria"
          >
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </div>

        {message && <p role="status" className="mt-4 rounded-xl bg-[#f5e7aa] px-4 py-3 text-sm font-semibold text-[#5d4514]">{message}</p>}
        {error && (
          <div role="alert" className="mt-8 rounded-2xl border border-[#efc7bf] bg-white p-6 text-center">
            <p className="text-sm text-[#8b3830]">{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setError("");
                setReloadKey((current) => current + 1);
              }}
              className="mt-4 rounded-full bg-[#2d1d1e] px-5 py-2 text-sm font-semibold text-white"
            >
              Tentar novamente
            </button>
          </div>
        )}
        {loading && <p className="mt-8 text-center text-sm text-[#6a5555]">Carregando produtos...</p>}
        {!loading && !error && filtered.length === 0 && (
          <p className="mt-8 rounded-2xl bg-white p-6 text-center text-sm text-[#6a5555]">
            {products.length ? "Nenhum produto encontrado com esses filtros." : "Ainda não há produtos disponíveis."}
          </p>
        )}
        {!loading && !error && filtered.length > 0 && (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((product) => (
              <article key={product.id} className="overflow-hidden rounded-[24px] border border-[#eadbb1] bg-white shadow-sm">
                <Link href={`/produtos/${product.id}`}>
                  <div className="flex h-52 items-center justify-center bg-[#fff8e5] p-8">
                    <Image
                      src={product.imageUrl || "/logo-paty-flores.svg"}
                      alt=""
                      width={480}
                      height={320}
                      unoptimized
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </Link>
                <div className="p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a47a16]">{product.category}</p>
                  <Link href={`/produtos/${product.id}`}>
                    <h2 className="mt-2 text-lg font-semibold hover:text-[#a47a16]">{product.name}</h2>
                  </Link>
                  <p className="mt-2 min-h-12 text-sm leading-6 text-[#6a5555]">{product.description}</p>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <strong>{price(product.price)}</strong>
                    <button
                      type="button"
                      disabled={product.stock < 1}
                      onClick={() => {
                        if (!localStorage.getItem("paty_token")) {
                          router.push("/login");
                          return;
                        }
                        addToCart(product);
                        setMessage(`${product.name} foi adicionado ao carrinho.`);
                      }}
                      className="rounded-full bg-[#2d1d1e] px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {product.stock > 0 ? "Adicionar" : "Indisponível"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f7f4f0]"><StoreHeader /><p className="p-8 text-center">Carregando produtos...</p></div>}>
      <ProductsContent />
    </Suspense>
  );
}
