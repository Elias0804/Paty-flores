import { Prisma } from "../../generated/prisma/index.js";
import { prisma } from "../lib/prisma.js";
import { enqueuePriceChangeNotifications } from "./notification.service.js";

type CatalogProduct = {
  id?: string;
  retailer_id?: string;
  name?: string;
  description?: string;
  price?: string | number | { amount?: string | number; currency?: string };
  currency?: string;
  image_url?: string;
  url?: string;
  availability?: string;
  additional_image_urls?: unknown;
  additional_variant_attributes?: unknown;
  age_group?: unknown;
  category?: string;
  color?: unknown;
  condition?: unknown;
  gender?: unknown;
  gtin?: unknown;
  inventory?: unknown;
  material?: unknown;
  quantity_to_sell_on_facebook?: unknown;
  product_type?: string;
  sale_price?: unknown;
  sale_price_end_date?: unknown;
  sale_price_start_date?: unknown;
  size?: unknown;
  tags?: unknown;
  visibility?: unknown;
  brand?: string;
  [key: string]: unknown;
};

type CatalogPage = {
  data?: CatalogProduct[];
  paging?: { cursors?: { after?: string } };
  error?: { code?: number; message?: string };
};

type ImportedCatalogProduct = {
  whatsappProductId: string;
  whatsappRetailerId: string | null;
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  brand: string | null;
  imageUrl: string | null;
  whatsappProductUrl: string | null;
  whatsappAvailability: string | null;
  whatsappCatalogData: Prisma.InputJsonValue;
};

const PAGE_SIZE = 100;
const MAX_CATALOG_PRODUCTS = 10_000;
const MAX_CATALOG_ISSUES = 10;
const DEFAULT_GRAPH_API_VERSION = "v27.0";
const PRODUCT_FIELDS = [
  "id",
  "retailer_id",
  "name",
  "description",
  "price",
  "currency",
  "image_url",
  "additional_image_urls",
  "additional_variant_attributes",
  "url",
  "availability",
  "age_group",
  "category",
  "color",
  "condition",
  "gender",
  "gtin",
  "inventory",
  "material",
  "quantity_to_sell_on_facebook",
  "product_type",
  "sale_price",
  "sale_price_end_date",
  "sale_price_start_date",
  "size",
  "tags",
  "visibility",
  "brand",
].join(",");

export function getWhatsAppCatalogStatus() {
  const missing: string[] = [];
  if (!process.env.WHATSAPP_ACCESS_TOKEN?.trim()) missing.push("WHATSAPP_ACCESS_TOKEN");
  if (!process.env.WHATSAPP_CATALOG_ID?.trim()) missing.push("WHATSAPP_CATALOG_ID");

  return {
    configured: missing.length === 0,
    missing,
    apiVersion: process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || DEFAULT_GRAPH_API_VERSION,
  };
}

function getCatalogConfiguration() {
  const status = getWhatsAppCatalogStatus();
  if (!status.configured) {
    throw new Error(`Configure no backend: ${status.missing.join(", ")}.`);
  }

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const catalogId = process.env.WHATSAPP_CATALOG_ID?.trim();
  const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || DEFAULT_GRAPH_API_VERSION;
  if (!accessToken || !catalogId) {
    throw new Error("Configure WHATSAPP_ACCESS_TOKEN e WHATSAPP_CATALOG_ID no backend.");
  }

  if (!/^\d+$/.test(catalogId)) {
    throw new Error("WHATSAPP_CATALOG_ID deve conter apenas o ID numérico do catálogo.");
  }
  if (!/^v\d+\.\d+$/.test(apiVersion)) {
    throw new Error("WHATSAPP_GRAPH_API_VERSION deve estar no formato vNN.N.");
  }

  return { accessToken, catalogId, apiVersion };
}

function parsePrice(value: CatalogProduct["price"], itemCurrency?: string) {
  const amount = typeof value === "object" && value !== null ? value.amount : value;
  const currency = itemCurrency
    ?? (typeof value === "object" && value !== null ? value.currency : undefined)
    ?? (typeof amount === "string" ? amount.trim().match(/\b([A-Z]{3})$/)?.[1] : undefined);

  if (typeof amount !== "string" && typeof amount !== "number") {
    throw new Error("Um produto do catálogo está sem preço válido.");
  }
  if (typeof currency !== "string" || currency.trim().toUpperCase() !== "BRL") {
    throw new Error("O catálogo deve usar a moeda BRL para importar os preços.");
  }

  let numeric = String(amount).trim().replace(/[^\d,.-]/g, "");
  const commaIndex = numeric.lastIndexOf(",");
  const dotIndex = numeric.lastIndexOf(".");
  if (commaIndex >= 0 && dotIndex >= 0) {
    numeric = commaIndex > dotIndex
      ? numeric.replace(/\./g, "").replace(",", ".")
      : numeric.replace(/,/g, "");
  } else if (commaIndex >= 0) {
    numeric = numeric.replace(",", ".");
  }

  const price = Number(numeric);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error("Um produto do catálogo está com preço inválido.");
  }
  return Number(price.toFixed(2));
}

function httpsUrl(value: unknown, field: string, productId: string) {
  if (typeof value !== "string" || !value.trim()) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`O produto ${productId} tem ${field} inválido no catálogo.`);
  }
  if (url.protocol !== "https:") {
    throw new Error(`O produto ${productId} precisa usar HTTPS em ${field}.`);
  }
  return url.toString();
}

function mapCatalogProduct(product: CatalogProduct): ImportedCatalogProduct {
  const id = typeof product.id === "string" ? product.id.trim() : "";
  const name = typeof product.name === "string" ? product.name.trim() : "";
  if (!id || name.length < 2) {
    throw new Error("O catálogo contém um produto sem ID ou nome válido.");
  }

  const currency = typeof product.currency === "string"
    ? product.currency
    : typeof product.price === "object" && product.price !== null
      ? product.price.currency
      : undefined;

  return {
    whatsappProductId: id,
    whatsappRetailerId: typeof product.retailer_id === "string" ? product.retailer_id : null,
    name,
    description: typeof product.description === "string" ? product.description.trim() : "",
    price: parsePrice(product.price, currency),
    currency: "BRL",
    category: typeof product.product_type === "string" && product.product_type.trim()
      ? product.product_type.trim()
      : typeof product.category === "string" && product.category.trim()
        ? product.category.trim()
      : "Importados do WhatsApp",
    brand: typeof product.brand === "string" && product.brand.trim() ? product.brand.trim() : null,
    imageUrl: httpsUrl(product.image_url, "imagem", id),
    whatsappProductUrl: httpsUrl(product.url, "URL", id),
    whatsappAvailability: typeof product.availability === "string" ? product.availability : null,
    whatsappCatalogData: JSON.parse(JSON.stringify(product)) as Prisma.InputJsonValue,
  };
}

async function fetchCatalogProducts() {
  const { accessToken, catalogId, apiVersion } = getCatalogConfiguration();
  const products: CatalogProduct[] = [];
  const cursors = new Set<string>();
  let after: string | undefined;

  while (true) {
    const url = new URL(`https://graph.facebook.com/${apiVersion}/${catalogId}/products`);
    url.searchParams.set("fields", PRODUCT_FIELDS);
    url.searchParams.set("limit", String(PAGE_SIZE));
    if (after) url.searchParams.set("after", after);

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(30_000),
    });
    const result = await response.json() as CatalogPage;
    if (!response.ok) {
      const code = result.error?.code;
      const details = result.error?.message?.trim();
      throw new Error(
        `A Meta Graph API recusou a leitura do catálogo (HTTP ${response.status}${code ? `, código ${code}` : ""})${details ? `: ${details}` : ""}. Confira o token, as permissões e o ID do catálogo.`,
      );
    }
    if (!Array.isArray(result.data)) {
      throw new Error("A Meta Graph API retornou uma resposta de catálogo inválida.");
    }
    products.push(...result.data);
    if (products.length > MAX_CATALOG_PRODUCTS) {
      throw new Error(`O catálogo excede o limite seguro de ${MAX_CATALOG_PRODUCTS} itens por sincronização.`);
    }

    const nextCursor = result.paging?.cursors?.after;
    if (result.data.length < PAGE_SIZE) break;
    if (!nextCursor || cursors.has(nextCursor)) {
      throw new Error("A Meta Graph API não forneceu uma página seguinte válida; a importação foi interrompida.");
    }
    cursors.add(nextCursor);
    after = nextCursor;
  }

  return products;
}

export function parseCatalogProducts(products: CatalogProduct[]) {
  const parsed: ImportedCatalogProduct[] = [];
  const skipped: { id: string | null; name: string | null; reason: string }[] = [];
  const seenIds = new Set<string>();

  for (const product of products) {
    const id = typeof product.id === "string" ? product.id.trim() : null;
    const name = typeof product.name === "string" ? product.name.trim() : null;
    if (id && seenIds.has(id)) {
      skipped.push({ id, name, reason: "ID duplicado no catálogo." });
      continue;
    }
    if (id) seenIds.add(id);

    try {
      parsed.push(mapCatalogProduct(product));
    } catch (error) {
      skipped.push({
        id,
        name,
        reason: error instanceof Error ? error.message : "Produto inválido no catálogo.",
      });
    }
  }

  return { parsed, skipped };
}

async function getCatalogInspection() {
  const fetched = await fetchCatalogProducts();
  const { parsed, skipped } = parseCatalogProducts(fetched);
  const existing = parsed.length
    ? await prisma.product.findMany({
      where: { whatsappProductId: { in: parsed.map((product) => product.whatsappProductId) } },
      select: { whatsappProductId: true },
    })
    : [];
  const existingIds = new Set(existing.map((product) => product.whatsappProductId));
  const newProducts = parsed.filter((product) => !existingIds.has(product.whatsappProductId)).length;

  return {
    total: fetched.length,
    ready: parsed.length,
    newProducts,
    updatedProducts: parsed.length - newProducts,
    skippedCount: skipped.length,
    skipped: skipped.slice(0, MAX_CATALOG_ISSUES),
  };
}

export async function previewWhatsAppCatalog() {
  return getCatalogInspection();
}

export async function syncWhatsAppCatalog() {
  const fetched = await fetchCatalogProducts();
  const { parsed: products, skipped } = parseCatalogProducts(fetched);
  if (products.length === 0) {
    return {
      imported: 0,
      updated: 0,
      total: fetched.length,
      skippedCount: skipped.length,
      skipped: skipped.slice(0, MAX_CATALOG_ISSUES),
    };
  }

  const result = await prisma.$transaction(async (transaction) => {
    const categoryNames = [...new Set(products.map((product) => product.category))];
    await transaction.category.createMany({
      data: categoryNames.map((name) => ({ name })),
      skipDuplicates: true,
    });

    const existingProducts = await transaction.product.findMany({
      where: { whatsappProductId: { in: products.map((product) => product.whatsappProductId) } },
      select: { id: true, name: true, price: true, whatsappProductId: true, stock: true },
    });
    const existingByWhatsAppId = new Map<string, { id: string; name: string; price: number; stock: number }>();
    for (const product of existingProducts) {
      if (product.whatsappProductId) {
        existingByWhatsAppId.set(product.whatsappProductId, {
          id: product.id,
          name: product.name,
          price: Number(product.price),
          stock: product.stock,
        });
      }
    }

    const newProducts: Prisma.ProductCreateManyInput[] = [];
    const priceChanges: { id: string; name: string; oldPrice: number; newPrice: number }[] = [];
    let updated = 0;

    for (const product of products) {
      const existing = existingByWhatsAppId.get(product.whatsappProductId);
      const productData = {
        name: product.name,
        description: product.description,
        price: product.price,
        category: product.category,
        imageUrl: product.imageUrl,
        brand: product.brand,
        whatsappRetailerId: product.whatsappRetailerId,
        whatsappProductUrl: product.whatsappProductUrl,
        whatsappAvailability: product.whatsappAvailability,
        whatsappCurrency: product.currency,
        whatsappCatalogData: product.whatsappCatalogData,
      };

      if (existing) {
        await transaction.product.update({
          where: { id: existing.id },
          data: { ...productData, stock: existing.stock },
        });
        if (existing.price !== product.price) {
          priceChanges.push({
            id: existing.id,
            name: product.name,
            oldPrice: existing.price,
            newPrice: product.price,
          });
        }
        updated += 1;
      } else {
        newProducts.push({ ...productData, whatsappProductId: product.whatsappProductId, stock: 0 });
      }
    }

    const createResult = await transaction.product.createMany({ data: newProducts, skipDuplicates: true });
    for (const priceChange of priceChanges) {
      await enqueuePriceChangeNotifications(transaction, priceChange);
    }
    return { imported: createResult.count, updated, total: fetched.length };
  }, { timeout: 120_000 });

  return {
    ...result,
    skippedCount: skipped.length,
    skipped: skipped.slice(0, MAX_CATALOG_ISSUES),
  };
}
