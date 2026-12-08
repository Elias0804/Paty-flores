import { z } from "zod";

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Informe uma cor hexadecimal válida.");

function isHttpUrl(value: string) {
  const result = z.url().safeParse(value);
  if (!result.success) return false;
  const protocol = new URL(value).protocol;
  return protocol === "http:" || protocol === "https:";
}

export const defaultStorefront = {
  announcement: "",
  whatsappPhone: "",
  storeAddress: "R. das Flores, Tijuca, Rio de Janeiro - RJ, 20540-092",
  storeAddressReference: "R. Major Ávila, 1, quiosque 3, Tijuca",
  companyCnpj: "34526906000166",
  mapsUrl: "https://share.google/lDUcpeg6DNTfOoZEj",
  storeHours: "Loja física aberta 24 horas",
  onlineOrderHours: "Pedidos online recebidos das 8h às 17h (horário de Brasília)",
  pixKey: "",
  paymentLink: "",
  brandName: "Paty Flores",
  brandDescription: "Floricultura & presentes",
  heroEyebrow: "Loja oficial",
  heroTitle: "Flores, plantas e",
  heroHighlight: "presentes com alma.",
  heroDescription: "Descubra plantas, vasos, arranjos, buquês e presentes especiais para decorar, surpreender e transformar cada momento em uma experiência acolhedora.",
  heroImageUrl: "/logo-paty-flores.svg",
  heroPrimaryButton: "Comprar agora",
  heroSecondaryButton: "Minha conta e perfil",
  deliveryFeatureLabel: "Taxa de entrega",
  deliveryFeatureValue: "calculada automaticamente por bairro ou rua",
  paymentFeatureLabel: "Pagamento seguro",
  paymentFeatureValue: "Pix, link de pagamento e WhatsApp",
  supportFeatureLabel: "Atendimento",
  supportFeatureValue: "suporte ao cliente",
  categoryEyebrow: "Categorias",
  categoryTitle: "Escolha o que combina com você",
  productsEyebrow: "Catálogo atualizado",
  productsTitle: "Produtos da loja",
  careEyebrow: "Aprenda a cuidar",
  careTitle: "Plantas que vivem felizes no seu espaço",
  careTips: [
    { id: "tip-1", text: "Regue conforme o nível de luz e clima do ambiente.", productId: "" },
    { id: "tip-2", text: "Use vasos com boa drenagem para plantas mais sensíveis.", productId: "" },
    { id: "tip-3", text: "Mantenha as flores em local fresco e longe de calor direto.", productId: "" },
  ],
  accountEyebrow: "Área do cliente",
  accountTitle: "Sua conta Paty Flores",
  cartEyebrow: "Carrinho",
  cartTitle: "Resumo do pedido",
  paymentTitle: "Pagamento",
  footerText: "© 2026 Paty Flores",
  colors: {
    background: "#f7f4f0",
    primary: "#2d1d1e",
    accent: "#e0b63b",
    accentSoft: "#f3d77d",
  },
};

export const storefrontSchema = z.object({
  announcement: z.string().trim().max(180),
  whatsappPhone: z.string().trim().max(30).refine(
    (value) => value === "" || /^\+?[\d\s()-]{10,20}$/.test(value),
    "Informe o telefone do WhatsApp com DDD e código do país.",
  ),
  storeAddress: z.string().trim().min(5).max(180),
  storeAddressReference: z.string().trim().max(180),
  companyCnpj: z.string().trim().regex(/^\d{14}$/, "Informe um CNPJ com 14 dígitos."),
  mapsUrl: z.string().trim().max(1000).refine(
    (value) => value === "" || isHttpUrl(value),
    "Informe uma URL válida para o mapa.",
  ),
  storeHours: z.string().trim().min(1).max(100),
  onlineOrderHours: z.string().trim().min(1).max(120),
  pixKey: z.string().trim().max(200),
  paymentLink: z.string().trim().max(1000).refine(
    (value) => value === "" || isHttpUrl(value),
    "Informe uma URL válida para o link de pagamento.",
  ),
  brandName: z.string().trim().min(1).max(60),
  brandDescription: z.string().trim().min(1).max(100),
  heroEyebrow: z.string().trim().min(1).max(80),
  heroTitle: z.string().trim().min(1).max(100),
  heroHighlight: z.string().trim().min(1).max(100),
  heroDescription: z.string().trim().min(1).max(500),
  heroImageUrl: z.string().trim().max(1000).refine(
    (value) => value === "" || value.startsWith("/") && !value.startsWith("//") || isHttpUrl(value),
    "Informe uma URL ou caminho de imagem válido.",
  ),
  heroPrimaryButton: z.string().trim().min(1).max(60),
  heroSecondaryButton: z.string().trim().min(1).max(60),
  deliveryFeatureLabel: z.string().trim().min(1).max(60),
  deliveryFeatureValue: z.string().trim().min(1).max(100),
  paymentFeatureLabel: z.string().trim().min(1).max(60),
  paymentFeatureValue: z.string().trim().min(1).max(100),
  supportFeatureLabel: z.string().trim().min(1).max(60),
  supportFeatureValue: z.string().trim().min(1).max(100),
  categoryEyebrow: z.string().trim().min(1).max(80),
  categoryTitle: z.string().trim().min(1).max(100),
  productsEyebrow: z.string().trim().min(1).max(80),
  productsTitle: z.string().trim().min(1).max(100),
  careEyebrow: z.string().trim().min(1).max(80),
  careTitle: z.string().trim().min(1).max(120),
  careTips: z.array(z.object({
    id: z.string().trim().min(1).max(60),
    text: z.string().trim().min(1).max(180),
    productId: z.string().trim().max(100),
  })).max(12),
  accountEyebrow: z.string().trim().min(1).max(80),
  accountTitle: z.string().trim().min(1).max(100),
  cartEyebrow: z.string().trim().min(1).max(60),
  cartTitle: z.string().trim().min(1).max(100),
  paymentTitle: z.string().trim().min(1).max(80),
  footerText: z.string().trim().min(1).max(120),
  colors: z.object({
    background: colorSchema,
    primary: colorSchema,
    accent: colorSchema,
    accentSoft: colorSchema,
  }),
});

export function parseStorefrontSettings(content: unknown) {
  if (typeof content !== "object" || content === null || Array.isArray(content)) {
    return storefrontSchema.parse(defaultStorefront);
  }

  const saved = content as Record<string, unknown>;
  const careTips = Array.isArray(saved.careTips)
    ? saved.careTips.map((tip, index) => typeof tip === "string"
      ? { id: `legacy-tip-${index + 1}`, text: tip, productId: "" }
      : tip)
    : defaultStorefront.careTips;
  const savedColors = typeof saved.colors === "object" && saved.colors !== null && !Array.isArray(saved.colors)
    ? saved.colors as Record<string, unknown>
    : {};

  return storefrontSchema.parse({
    ...defaultStorefront,
    ...saved,
    careTips,
    colors: { ...defaultStorefront.colors, ...savedColors },
  });
}
