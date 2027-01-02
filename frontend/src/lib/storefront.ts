export type StorefrontSettings = {
  announcement: string;
  whatsappPhone: string;
  storeAddress: string;
  storeAddressReference: string;
  companyCnpj: string;
  mapsUrl: string;
  storeHours: string;
  onlineOrderHours: string;
  pixKey: string;
  paymentLink: string;
  brandName: string;
  brandDescription: string;
  heroEyebrow: string;
  heroTitle: string;
  heroHighlight: string;
  heroDescription: string;
  heroImageUrl: string;
  heroPrimaryButton: string;
  heroSecondaryButton: string;
  deliveryFeatureLabel: string;
  deliveryFeatureValue: string;
  paymentFeatureLabel: string;
  paymentFeatureValue: string;
  supportFeatureLabel: string;
  supportFeatureValue: string;
  categoryEyebrow: string;
  categoryTitle: string;
  productsEyebrow: string;
  productsTitle: string;
  careEyebrow: string;
  careTitle: string;
  careTips: { id: string; text: string; productId: string }[];
  accountEyebrow: string;
  accountTitle: string;
  cartEyebrow: string;
  cartTitle: string;
  paymentTitle: string;
  footerText: string;
  colors: {
    background: string;
    primary: string;
    accent: string;
    accentSoft: string;
  };
};

export const DEFAULT_STOREFRONT_SETTINGS: StorefrontSettings = {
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

export function getWhatsAppNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  const international = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return /^\d{12,15}$/.test(international) ? international : "";
}

export function parseWhatsAppContact(value: string) {
  const contact = value.trim();
  if (!contact) return "";

  if (/^https?:\/\//i.test(contact)) {
    try {
      const url = new URL(contact);
      const host = url.hostname.toLowerCase();
      if (host === "wa.me") {
        return getWhatsAppNumber(url.pathname.split("/").filter(Boolean)[0] ?? "");
      }
      if (host === "api.whatsapp.com" || host === "whatsapp.com" || host === "www.whatsapp.com") {
        return getWhatsAppNumber(url.searchParams.get("phone") ?? "");
      }
      return "";
    } catch {
      return "";
    }
  }

  return getWhatsAppNumber(contact);
}
