"use client";

import { FormEvent, startTransition, useEffect, useMemo, useState } from "react";
import NextImage from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_URL } from "../../lib/store";
import { DEFAULT_STOREFRONT_SETTINGS, parseWhatsAppContact, type StorefrontSettings } from "../../lib/storefront";

type Product = {
  id?: string;
  name: string;
  description: string;
  price: number;
  category: string;
  stock: number;
  imageUrl?: string;
};

type UserSession = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "CUSTOMER";
};

type AdminOrder = {
  id: string;
  status: string;
  fulfillmentMethod?: "DELIVERY" | "PICKUP";
  paymentMethod?: "PIX" | "WHATSAPP" | "PAYMENT_LINK";
  paymentInstructions?: string | null;
  total: number | string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  recipientName?: string | null;
  recipientMessage?: string | null;
  anonymousGift?: boolean;
  giftFee?: number | string;
  items: { id: string; name: string; quantity: number }[];
};
type PaymentResponseDraft = {
  paymentMethod: NonNullable<AdminOrder["paymentMethod"]>;
  paymentInstructions: string;
};

type AdminCustomer = {
  id: string;
  name: string;
  email: string;
  whatsappNumber: string | null;
  whatsappVerified: boolean;
  priceAlertsOptIn: boolean;
  createdAt: string;
  _count: { orders: number };
};

type Category = {
  id: string;
  name: string;
  imageUrl?: string | null;
};

type WhatsAppCatalogStatus = {
  configured: boolean;
  missing: string[];
  apiVersion: string;
};

type WhatsAppCatalogPreview = {
  total: number;
  ready: number;
  newProducts: number;
  updatedProducts: number;
  skippedCount: number;
  skipped: { id: string | null; name: string | null; reason: string }[];
};

type NotificationStatus = {
  configuration: {
    email: { configured: boolean; missing: string[] };
    whatsapp: { configured: boolean; missing: string[] };
  };
  pending: number;
  failed: number;
  latestFailures: { id: string; channel: string; template: string; lastError: string | null; createdAt: string }[];
};

type DeliveryRate = {
  id: string;
  location: string;
  matchType: "NEIGHBORHOOD" | "STREET";
  fee: number | string;
};

type DeliveryExclusion = {
  id: string;
  location: string;
  matchType: "NEIGHBORHOOD" | "STREET";
};

const storefrontFieldGroups: {
  title: string;
  fields: { key: Exclude<keyof StorefrontSettings, "careTips" | "colors">; label: string; multiline?: boolean }[];
}[] = [
  {
    title: "Marca e destaque principal",
    fields: [
      { key: "announcement", label: "Aviso no topo (opcional)" },
      { key: "brandName", label: "Nome da loja" },
      { key: "brandDescription", label: "Descrição da marca" },
      { key: "heroEyebrow", label: "Identificação acima do título" },
      { key: "heroTitle", label: "Título principal" },
      { key: "heroHighlight", label: "Destaque do título" },
      { key: "heroDescription", label: "Texto principal", multiline: true },
      { key: "heroImageUrl", label: "Imagem principal (URL ou caminho)" },
      { key: "heroPrimaryButton", label: "Botão principal" },
      { key: "heroSecondaryButton", label: "Botão secundário" },
    ],
  },
  {
    title: "Vitrine e informações",
    fields: [
      { key: "deliveryFeatureLabel", label: "Título do cartão de entrega" },
      { key: "deliveryFeatureValue", label: "Texto do cartão de entrega" },
      { key: "paymentFeatureLabel", label: "Título do cartão de pagamento" },
      { key: "paymentFeatureValue", label: "Texto do cartão de pagamento" },
      { key: "supportFeatureLabel", label: "Título do cartão de atendimento" },
      { key: "supportFeatureValue", label: "Texto do cartão de atendimento" },
      { key: "categoryEyebrow", label: "Identificação da seção de categorias" },
      { key: "categoryTitle", label: "Título da seção de categorias" },
      { key: "productsEyebrow", label: "Identificação dos produtos" },
      { key: "productsTitle", label: "Título dos produtos" },
      { key: "careEyebrow", label: "Identificação da seção de cuidados" },
      { key: "careTitle", label: "Título da seção de cuidados" },
    ],
  },
  {
    title: "Contato, retirada e pagamento",
    fields: [
      { key: "whatsappPhone", label: "WhatsApp comercial (ex.: +55 21 99999-9999)" },
      { key: "storeAddress", label: "Endereço da loja" },
      { key: "storeAddressReference", label: "Referência do endereço" },
      { key: "companyCnpj", label: "CNPJ" },
      { key: "mapsUrl", label: "Link do mapa" },
      { key: "storeHours", label: "Horário da loja física" },
      { key: "pixKey", label: "Chave Pix" },
      { key: "paymentLink", label: "Link de pagamento" },
    ],
  },
  {
    title: "Conta, carrinho e rodapé",
    fields: [
      { key: "accountEyebrow", label: "Identificação da área da conta" },
      { key: "accountTitle", label: "Título padrão da conta" },
      { key: "cartEyebrow", label: "Identificação do carrinho" },
      { key: "cartTitle", label: "Título do resumo do pedido" },
      { key: "paymentTitle", label: "Título das formas de pagamento" },
      { key: "footerText", label: "Texto do rodapé" },
    ],
  },
];

const EMPTY_PRODUCT: Product = {
  name: "",
  description: "",
  price: 0,
  category: "",
  stock: 0,
  imageUrl: "",
};

async function optimizeImageFile(file: File) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Escolha um arquivo de imagem.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("A foto deve ter no máximo 12 MB.");
  }

  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Não foi possível ler a imagem."));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const loadedImage = new Image();
    loadedImage.onload = () => resolve(loadedImage);
    loadedImage.onerror = () => reject(new Error("O arquivo não contém uma imagem válida."));
    loadedImage.src = source;
  });

  const maxSize = 1400;
  const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível processar a imagem.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function AdminPage() {
  const router = useRouter();
  const [session, setSession] = useState<UserSession | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [deliveryRates, setDeliveryRates] = useState<DeliveryRate[]>([]);
  const [deliveryExclusions, setDeliveryExclusions] = useState<DeliveryExclusion[]>([]);
  const [storefrontSettings, setStorefrontSettings] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);
  const [whatsappCatalogStatus, setWhatsappCatalogStatus] = useState<WhatsAppCatalogStatus>({ configured: false, missing: [], apiVersion: "v27.0" });
  const [whatsappCatalogPreview, setWhatsappCatalogPreview] = useState<WhatsAppCatalogPreview | null>(null);
  const [previewingWhatsAppCatalog, setPreviewingWhatsAppCatalog] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus | null>(null);
  const [syncingWhatsAppCatalog, setSyncingWhatsAppCatalog] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [deliveryRateForm, setDeliveryRateForm] = useState({ location: "", matchType: "NEIGHBORHOOD" as DeliveryRate["matchType"], fee: "" });
  const [editingDeliveryRateId, setEditingDeliveryRateId] = useState<string | null>(null);
  const [deliveryExclusionForm, setDeliveryExclusionForm] = useState({ location: "", matchType: "NEIGHBORHOOD" as DeliveryExclusion["matchType"] });
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [paymentResponseDrafts, setPaymentResponseDrafts] = useState<Record<string, PaymentResponseDraft>>({});
  const [sendingPaymentResponseFor, setSendingPaymentResponseFor] = useState<string | null>(null);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [form, setForm] = useState<Product>(EMPTY_PRODUCT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [registerData, setRegisterData] = useState({ name: "", email: "", password: "", whatsappNumber: "", priceAlertsOptIn: false });
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [savingStorefront, setSavingStorefront] = useState(false);
  const [storefrontSaveMessage, setStorefrontSaveMessage] = useState("");
  const [savingWhatsAppContact, setSavingWhatsAppContact] = useState(false);
  const [whatsappContactSaveMessage, setWhatsappContactSaveMessage] = useState("");

  useEffect(() => {
    const storedToken = localStorage.getItem("paty_token");
    const storedUser = localStorage.getItem("paty_user");

    if (!storedToken || !storedUser) {
      router.replace("/login");
      return;
    }

    try {
      const storedSession = JSON.parse(storedUser) as UserSession;
      if (storedSession.role !== "ADMIN") {
        router.replace("/conta");
        return;
      }

      startTransition(() => {
        setToken(storedToken);
        setSession(storedSession);
        setAuthChecked(true);
      });
    } catch {
      localStorage.removeItem("paty_token");
      localStorage.removeItem("paty_user");
      router.replace("/login");
    }
  }, [router]);

  const isAdmin = useMemo(() => session?.role === "ADMIN", [session]);
  const whatsappContactNumber = parseWhatsAppContact(storefrontSettings.whatsappPhone);
  const whatsappContactUrl = whatsappContactNumber ? `https://wa.me/${whatsappContactNumber}` : "";

  async function fetchProducts(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/products`, {
        headers: {
          Authorization: `Bearer ${currentToken}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("A resposta do catálogo está inválida.");
        setProducts(data);
        return;
      }
      const result = await response.json().catch(() => ({}));
      throw new Error(result.message || "Não foi possível carregar os produtos.");
    } catch (error) {
      setProducts([]);
      setStatus(error instanceof Error ? error.message : "Não foi possível carregar os produtos.");
    }
  }

  async function fetchCategories() {
    try {
      const response = await fetch(`${API_URL}/api/categories`);
      if (response.ok) {
        const data = await response.json();
        setCategories(data.map((item: Category | string) =>
          typeof item === "string" ? { id: `category-${item}`, name: item } : item
        ));
      }
    } catch {
      setCategories([]);
    }
  }

  async function fetchDeliveryRates(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/shipping/rates`, {
        headers: { Authorization: `Bearer ${currentToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível carregar as taxas de entrega.");
      setDeliveryRates(result);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível carregar as taxas de entrega.");
    }
  }

  async function fetchDeliveryExclusions(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/shipping/exclusions`, {
        headers: { Authorization: `Bearer ${currentToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível carregar os locais sem entrega.");
      setDeliveryExclusions(result);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível carregar os locais sem entrega.");
    }
  }

  async function fetchStorefrontSettings() {
    try {
      const response = await fetch(`${API_URL}/api/storefront`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível carregar o conteúdo da página principal.");
      setStorefrontSettings(result);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível carregar o conteúdo da página principal.");
    }
  }

  async function fetchWhatsAppCatalogStatus(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/whatsapp/catalog/status`, {
        headers: { Authorization: `Bearer ${currentToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível verificar a conexão do catálogo WhatsApp.");
      setWhatsappCatalogStatus(result);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível verificar a conexão do catálogo WhatsApp.");
    }
  }

  async function fetchNotificationStatus(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/notifications/status`, {
        headers: { Authorization: `Bearer ${currentToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível carregar o estado das notificações.");
      setNotificationStatus(result);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível carregar o estado das notificações.");
    }
  }

  async function handleRetryNotification(id: string) {
    if (!token) return;
    try {
      const response = await fetch(`${API_URL}/api/notifications/${id}/retry`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível reenfileirar a notificação.");
      await fetchNotificationStatus(token);
      setStatus(result.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível reenfileirar a notificação.");
    }
  }

  async function handlePreviewWhatsAppCatalog() {
    if (!token || previewingWhatsAppCatalog || !whatsappCatalogStatus.configured) return;
    setPreviewingWhatsAppCatalog(true);
    setWhatsappCatalogPreview(null);
    try {
      const response = await fetch(`${API_URL}/api/whatsapp/catalog/preview`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível verificar o catálogo.");
      setWhatsappCatalogPreview(result);
      setStatus(`Verificação concluída: ${result.ready} de ${result.total} produtos prontos para importar.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível verificar o catálogo.");
    } finally {
      setPreviewingWhatsAppCatalog(false);
    }
  }

  async function handleSyncWhatsAppCatalog() {
    if (!token || syncingWhatsAppCatalog || !whatsappCatalogPreview?.ready) return;
    setSyncingWhatsAppCatalog(true);
    try {
      const response = await fetch(`${API_URL}/api/whatsapp/catalog/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível sincronizar o catálogo WhatsApp.");
      await Promise.all([fetchProducts(token), fetchCategories()]);
      setWhatsappCatalogPreview(null);
      setStatus(`Importação concluída: ${result.imported} novos, ${result.updated} atualizados; ${result.skippedCount} ignorados de ${result.total}. Produtos novos ficam sem estoque até você cadastrá-lo.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível sincronizar o catálogo WhatsApp.");
    } finally {
      setSyncingWhatsAppCatalog(false);
    }
  }

  async function fetchOrders(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/orders`, { headers: { Authorization: `Bearer ${currentToken}` } });
      if (response.ok) setOrders(await response.json());
    } catch {
      setOrders([]);
    }
  }

  async function fetchCustomers(currentToken: string) {
    try {
      const response = await fetch(`${API_URL}/api/customers`, { headers: { Authorization: `Bearer ${currentToken}` } });
      if (response.ok) setCustomers(await response.json());
    } catch {
      setCustomers([]);
    }
  }

  useEffect(() => {
    if (!token || !session) return;

    startTransition(() => {
      fetchProducts(token);
      fetchCategories();
      fetchDeliveryRates(token);
      fetchDeliveryExclusions(token);
      fetchStorefrontSettings();
      fetchWhatsAppCatalogStatus(token);
      if (session.role === "ADMIN") {
        fetchNotificationStatus(token);
        fetchOrders(token);
        fetchCustomers(token);
      }
    });
  }, [token, session]);

  async function updateOrderStatus(id: string, status: string) {
    if (!token) return;
    const response = await fetch(`${API_URL}/api/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    if (response.ok) {
      const updated = await response.json();
      setOrders((current) => current.map((order) => (order.id === id ? updated : order)));
      setStatus("Status do pedido atualizado.");
    }
  }

  async function sendPaymentInstructions(order: AdminOrder) {
    if (!token) return;
    const draft = paymentResponseDrafts[order.id] ?? {
      paymentMethod: order.paymentMethod ?? "PIX",
      paymentInstructions: order.paymentInstructions ?? "",
    };
    if (!draft.paymentInstructions.trim()) {
      setStatus("Escreva as instruções de pagamento antes de enviar.");
      return;
    }

    setSendingPaymentResponseFor(order.id);
    setStatus("");
    try {
      const response = await fetch(`${API_URL}/api/orders/${order.id}/payment-instructions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(draft),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível enviar as instruções de pagamento.");
      setOrders((current) => current.map((currentOrder) => currentOrder.id === order.id ? result : currentOrder));
      setPaymentResponseDrafts((current) => ({
        ...current,
        [order.id]: { paymentMethod: result.paymentMethod, paymentInstructions: result.paymentInstructions },
      }));
      setStatus(`Instruções salvas e e-mail enfileirado para ${order.customerEmail}.`);
    } catch (sendError) {
      setStatus(sendError instanceof Error ? sendError.message : "Não foi possível enviar as instruções de pagamento.");
    } finally {
      setSendingPaymentResponseFor(null);
    }
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setStatus("Entrando...");

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Erro ao entrar.");
      }

      const user = result.user as UserSession;
      localStorage.setItem("paty_token", result.token);
      localStorage.setItem("paty_user", JSON.stringify(user));
      setToken(result.token);
      setSession(user);
      setStatus(`Login realizado como ${user.role}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao entrar.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setStatus("Cadastrando cliente...");

    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(registerData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Erro ao cadastrar.");
      }

      setStatus(`Cliente cadastrado com sucesso. Agora faça login.`);
      setRegisterData({ name: "", email: "", password: "", whatsappNumber: "", priceAlertsOptIn: false });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao cadastrar cliente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitProduct(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    if (!form.category.trim()) {
      setStatus("Selecione ou crie uma categoria.");
      return;
    }

    const payload = {
      ...form,
      price: Number(form.price),
      stock: Number(form.stock),
    };

    try {
      const url = editingId ? `${API_URL}/api/products/${editingId}` : `${API_URL}/api/products`;
      const method = editingId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Erro ao salvar produto.");
      }

      setStatus(editingId ? "Produto atualizado." : "Produto cadastrado.");
      setForm(EMPTY_PRODUCT);
      setEditingId(null);
      setProducts((current) => {
        if (editingId) {
          return current.map((item) => (item.id === editingId ? result : item));
        }
        return [result, ...current];
      });
      if (!categories.some((category) => category.name === result.category)) {
        await fetchCategories();
      }
      setCategorySearch(result.category);
      setCategoryMenuOpen(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao salvar produto.");
    }
  }

  async function handleSaveDeliveryRate(event: FormEvent) {
    event.preventDefault();
    if (!token) return;

    const location = deliveryRateForm.location.trim();
    const fee = Number(deliveryRateForm.fee.replace(",", "."));
    if (location.length < 2 || !Number.isFinite(fee) || fee < 0) {
      setStatus("Informe um bairro ou rua válido e uma taxa igual ou maior que zero.");
      return;
    }

    try {
      const response = await fetch(
        editingDeliveryRateId ? `${API_URL}/api/shipping/rates/${editingDeliveryRateId}` : `${API_URL}/api/shipping/rates`,
        {
          method: editingDeliveryRateId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ location, matchType: deliveryRateForm.matchType, fee }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível salvar a taxa.");

      setDeliveryRates((current) => {
        const next = editingDeliveryRateId
          ? current.map((rate) => rate.id === editingDeliveryRateId ? result : rate)
          : [...current, result];
        return next.sort((a, b) => a.matchType.localeCompare(b.matchType) || a.location.localeCompare(b.location));
      });
      setDeliveryRateForm({ location: "", matchType: "NEIGHBORHOOD", fee: "" });
      setEditingDeliveryRateId(null);
      setStatus(editingDeliveryRateId ? "Taxa de entrega atualizada." : "Taxa de entrega cadastrada.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível salvar a taxa.");
    }
  }

  async function handleDeleteDeliveryRate(rate: DeliveryRate) {
    if (!token || !window.confirm(`Excluir a taxa de entrega de ${rate.location}?`)) return;

    try {
      const response = await fetch(`${API_URL}/api/shipping/rates/${rate.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message || "Não foi possível excluir a taxa.");
      }
      setDeliveryRates((current) => current.filter((item) => item.id !== rate.id));
      if (editingDeliveryRateId === rate.id) {
        setEditingDeliveryRateId(null);
        setDeliveryRateForm({ location: "", matchType: "NEIGHBORHOOD", fee: "" });
      }
      setStatus(`Taxa de ${rate.location} removida.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível excluir a taxa.");
    }
  }

  async function handleAddDeliveryExclusion(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    try {
      const response = await fetch(`${API_URL}/api/shipping/exclusions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(deliveryExclusionForm),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível cadastrar o local.");
      setDeliveryExclusions((current) => [...current, result].sort((a, b) => a.matchType.localeCompare(b.matchType) || a.location.localeCompare(b.location)));
      setDeliveryExclusionForm({ location: "", matchType: "NEIGHBORHOOD" });
      setStatus("Local sem entrega cadastrado.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível cadastrar o local.");
    }
  }

  async function handleDeleteDeliveryExclusion(exclusion: DeliveryExclusion) {
    if (!token || !window.confirm(`Remover ${exclusion.location} da lista de locais sem entrega?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/shipping/exclusions/${exclusion.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message || "Não foi possível remover o local.");
      }
      setDeliveryExclusions((current) => current.filter((item) => item.id !== exclusion.id));
      setStatus(`${exclusion.location} removido da lista.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível remover o local.");
    }
  }

  async function handleSaveStorefront(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      setStorefrontSaveMessage("Sua sessão expirou. Entre novamente para salvar as alterações.");
      return;
    }
    setSavingStorefront(true);
    setStorefrontSaveMessage("");
    try {
      const response = await fetch(`${API_URL}/api/storefront`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(storefrontSettings),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível salvar as alterações da página principal.");
      setStorefrontSettings(result);
      setStatus("Conteúdo e aparência da página principal atualizados.");
      setStorefrontSaveMessage("Alterações salvas com sucesso.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível salvar as alterações da página principal.";
      setStatus(message);
      setStorefrontSaveMessage(message);
    } finally {
      setSavingStorefront(false);
    }
  }

  async function handleSaveWhatsAppContact(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      setWhatsappContactSaveMessage("Sua sessão expirou. Entre novamente para salvar o contato.");
      return;
    }

    const whatsappPhone = parseWhatsAppContact(storefrontSettings.whatsappPhone);
    if (!whatsappPhone) {
      setWhatsappContactSaveMessage("Informe um telefone com DDI e DDD ou um link wa.me válido.");
      return;
    }

    setSavingWhatsAppContact(true);
    setWhatsappContactSaveMessage("");
    try {
      const response = await fetch(`${API_URL}/api/storefront`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...storefrontSettings, whatsappPhone }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível salvar o contato do WhatsApp.");
      setStorefrontSettings(result);
      setWhatsappContactSaveMessage("Contato do WhatsApp salvo.");
    } catch (error) {
      setWhatsappContactSaveMessage(error instanceof Error ? error.message : "Não foi possível salvar o contato do WhatsApp.");
    } finally {
      setSavingWhatsAppContact(false);
    }
  }

  async function handleCreateCategory(event: FormEvent) {
    event.preventDefault();
    if (!token) return;

    const name = categoryName.trim();
    if (name.length < 2) {
      setStatus("Informe um nome de categoria com pelo menos 2 caracteres.");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/categories`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao criar categoria.");

      setCategories((current) => [...current, result].sort((a, b) => a.name.localeCompare(b.name)));
      setCategoryName("");
      setStatus(`Categoria "${name}" criada.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao criar categoria.");
    }
  }

  async function handleRenameCategory(category: Category) {
    if (!token) return;
    const name = window.prompt("Novo nome da categoria", category.name)?.trim();
    if (!name || name === category.name) return;

    try {
      const response = await fetch(`${API_URL}/api/categories/${category.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Erro ao renomear categoria.");

      setCategories((current) => current.map((item) => item.id === category.id ? result : item).sort((a, b) => a.name.localeCompare(b.name)));
      setProducts((current) => current.map((product) => product.category === category.name ? { ...product, category: name } : product));
      if (form.category === category.name) {
        setForm((current) => ({ ...current, category: name }));
        setCategorySearch(name);
      }
      setStatus(`Categoria renomeada para "${name}".`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao renomear categoria.");
    }
  }

  async function handleDeleteCategory(category: Category) {
    if (!token) return;
    if (!window.confirm(`Excluir a categoria "${category.name}"?`)) return;

    try {
      const response = await fetch(`${API_URL}/api/categories/${category.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message || "Erro ao excluir categoria.");
      }

      setCategories((current) => current.filter((item) => item.id !== category.id));
      setStatus(`Categoria "${category.name}" excluída.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao excluir categoria.");
    }
  }

  async function handleImageChange(file: File | undefined) {
    if (!file) return;
    try {
      const imageUrl = await optimizeImageFile(file);
      setForm((current) => ({ ...current, imageUrl }));
      setStatus("Imagem pronta para o produto.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Não foi possível processar a imagem.");
    }
  }

  async function handleCategoryImageChange(category: Category, file: File | undefined) {
    if (!file || !token) return;
    try {
      const imageUrl = await optimizeImageFile(file);
      const response = await fetch(`${API_URL}/api/categories/image`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: category.name, imageUrl }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || `Não foi possível atualizar a imagem de ${category.name}.`);
      setCategories((current) => current.map((item) => item.name === category.name ? result : item));
      setStatus(`Imagem da categoria "${category.name}" atualizada.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : `Não foi possível atualizar a imagem de ${category.name}.`);
    }
  }

  async function handleClearCategoryImage(category: Category) {
    if (!token) return;
    try {
      const response = await fetch(`${API_URL}/api/categories/image`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: category.name, imageUrl: null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || `Não foi possível remover a imagem de ${category.name}.`);
      setCategories((current) => current.map((item) => item.name === category.name ? result : item));
      setStatus(`Imagem da categoria "${category.name}" removida.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : `Não foi possível remover a imagem de ${category.name}.`);
    }
  }

  function handleEdit(product: Product) {
    setEditingId(product.id ?? null);
    setForm(product);
    setCategorySearch(product.category);
    setCategoryMenuOpen(false);
  }

  async function handleDelete(id?: string) {
    if (!id || !token) return;

    try {
      const response = await fetch(`${API_URL}/api/products/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        throw new Error("Erro ao excluir produto.");
      }

      setProducts((current) => current.filter((product) => product.id !== id));
      setStatus("Produto removido.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erro ao remover produto.");
    }
  }

  function handleLogout() {
    localStorage.removeItem("paty_token");
    localStorage.removeItem("paty_user");
    setToken(null);
    setSession(null);
    window.dispatchEvent(new Event("auth-updated"));
    setStatus("Sessão encerrada.");
    router.push("/");
  }

  const orderGroups = [
    { key: "PENDING", label: "Pedidos recebidos" },
    { key: "CONFIRMED", label: "Pedidos confirmados" },
    { key: "PREPARING", label: "Pedidos em preparo" },
    { key: "OUT_FOR_DELIVERY", label: "Pedidos a caminho" },
    { key: "DELIVERED", label: "Pedidos realizados" },
    { key: "CANCELLED", label: "Pedidos cancelados" },
  ];

  if (!authChecked || !session || !isAdmin) return null;

  return (
    <main className="min-h-screen bg-[#faf7f2] p-6 text-[#1f1a1b]">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#8d6f1d]">Administrativo</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em]">Dashboard Paty Flores</h1>
            </div>

            {session ? (
              <div className="flex items-center gap-3">
                <Link href="/" className="rounded-full border border-[#d9c074] bg-white px-4 py-2 text-sm font-semibold text-[#2d1d1e]">
                  Voltar à loja
                </Link>
                <div className="rounded-full bg-[#f5e7aa] px-3 py-2 text-sm font-semibold text-[#4d3411]">
                  {session.role}
                </div>
                <button
                  onClick={handleLogout}
                  className="rounded-full bg-[#2d1d1e] px-4 py-2 text-sm font-semibold text-white"
                >
                  Sair
                </button>
              </div>
            ) : (
              <div className="rounded-full border border-[#efdca8] bg-[#fffdf8] px-3 py-2 text-sm font-medium text-[#4c3b3d]">
                Acesso restrito
              </div>
            )}
          </div>
        </header>

        {!session ? (
          <section className="overflow-hidden rounded-[32px] border border-[#ebd8a2] bg-white shadow-[0_24px_70px_rgba(83,57,19,0.1)] lg:grid lg:grid-cols-[0.85fr_1.15fr]">
            <div className="relative overflow-hidden bg-[#302021] p-7 text-[#fffaf5] sm:p-10">
              <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full border-[22px] border-[#e0b63b]/25" />
              <div className="relative z-10 flex h-full flex-col">
                <NextImage src="/logo-paty-flores.svg" alt="Paty Flores" width={192} height={48} className="h-auto w-48 brightness-0 invert" />
                <p className="mt-12 text-xs font-bold uppercase tracking-[0.24em] text-[#f1d36d]">Sua loja de flores</p>
                <h2 className="mt-3 max-w-sm text-3xl font-semibold leading-tight">Flores para celebrar o que importa.</h2>
                <p className="mt-4 max-w-sm text-sm leading-7 text-[#eadfdb]">
                  Entre para acompanhar seus pedidos ou crie uma conta para salvar seus dados e comprar com mais facilidade.
                </p>
                <ul className="mt-auto space-y-3 pt-10 text-sm text-[#fff4e9]">
                  {['Acompanhe seus pedidos', 'Finalize sua compra com agilidade', 'Receba novidades e ofertas'].map((item) => (
                    <li key={item} className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e0b63b] text-xs font-bold text-[#302021]">✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-6 sm:p-10">
              <div className="flex rounded-2xl bg-[#faf7f2] p-1" role="tablist" aria-label="Autenticação">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "login"}
                  onClick={() => { setAuthMode("login"); setStatus(""); setShowPassword(false); }}
                  className={`flex-1 rounded-xl px-4 py-3 text-sm font-semibold transition ${authMode === "login" ? "bg-white text-[#2d1d1e] shadow-sm" : "text-[#806b6b]"}`}
                >
                  Entrar
                </button>
              </div>

              {authMode === "login" ? (
                <form onSubmit={handleLogin} className="mt-8" aria-label="Entrar na conta">
                  <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Bem-vindo de volta</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em]">Acesse sua conta</h2>
                  <p className="mt-2 text-sm leading-6 text-[#806b6b]">Use seus dados para continuar sua experiência na Paty Flores.</p>

                  <div className="mt-7 space-y-4">
                    <label className="block text-sm font-semibold text-[#4c3b3d]">
                      E-mail
                      <input
                        required
                        autoComplete="email"
                        value={loginData.email}
                        onChange={(e) => setLoginData((current) => ({ ...current, email: e.target.value }))}
                        className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3.5 outline-none transition focus:border-[#c69d2f] focus:ring-4 focus:ring-[#f5e7aa]"
                        type="email"
                        placeholder="voce@email.com"
                      />
                    </label>

                    <label className="block text-sm font-semibold text-[#4c3b3d]">
                      Senha
                      <span className="relative mt-2 block">
                        <input
                          required
                          autoComplete="current-password"
                          value={loginData.password}
                          onChange={(e) => setLoginData((current) => ({ ...current, password: e.target.value }))}
                          className="w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3.5 pr-20 outline-none transition focus:border-[#c69d2f] focus:ring-4 focus:ring-[#f5e7aa]"
                          type={showPassword ? "text" : "password"}
                          placeholder="Digite sua senha"
                        />
                        <button type="button" onClick={() => setShowPassword((current) => !current)} className="absolute right-3 top-1/2 -translate-y-1/2 px-2 text-xs font-semibold text-[#8d6f1d]">
                          {showPassword ? "Ocultar" : "Mostrar"}
                        </button>
                      </span>
                    </label>
                  </div>

                  <button type="submit" disabled={loading} className="mt-7 w-full rounded-2xl bg-[#e0b63b] px-5 py-3.5 text-sm font-bold text-[#1a0f10] transition hover:bg-[#d2a225] disabled:cursor-wait disabled:opacity-60">
                    {loading ? "Entrando..." : "Entrar na minha conta"}
                  </button>
                  <p className="mt-4 text-center text-xs text-[#806b6b]">Este acesso é exclusivo para administradores da loja.</p>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="mt-8" aria-label="Criar conta de cliente">
                  <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Primeira visita?</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em]">Crie sua conta</h2>
                  <p className="mt-2 text-sm leading-6 text-[#806b6b]">Cadastre-se gratuitamente para comprar e acompanhar seus pedidos.</p>

                  <div className="mt-7 space-y-4">
                    <label className="block text-sm font-semibold text-[#4c3b3d]">
                      Nome completo
                      <input required minLength={2} autoComplete="name" value={registerData.name} onChange={(e) => setRegisterData((current) => ({ ...current, name: e.target.value }))} className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3.5 outline-none transition focus:border-[#c69d2f] focus:ring-4 focus:ring-[#f5e7aa]" type="text" placeholder="Como podemos chamar você?" />
                    </label>
                    <label className="block text-sm font-semibold text-[#4c3b3d]">
                      E-mail
                      <input required autoComplete="email" value={registerData.email} onChange={(e) => setRegisterData((current) => ({ ...current, email: e.target.value }))} className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3.5 outline-none transition focus:border-[#c69d2f] focus:ring-4 focus:ring-[#f5e7aa]" type="email" placeholder="voce@email.com" />
                    </label>
                    <label className="block text-sm font-semibold text-[#4c3b3d]">
                      WhatsApp com DDD
                      <input required autoComplete="tel" value={registerData.whatsappNumber} onChange={(e) => setRegisterData((current) => ({ ...current, whatsappNumber: e.target.value }))} className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3.5 outline-none transition focus:border-[#c69d2f] focus:ring-4 focus:ring-[#f5e7aa]" type="tel" placeholder="+55 21 99999-9999" />
                    </label>
                    <label className="block text-sm font-semibold text-[#4c3b3d]">
                      Crie uma senha
                      <span className="relative mt-2 block">
                        <input required minLength={6} autoComplete="new-password" value={registerData.password} onChange={(e) => setRegisterData((current) => ({ ...current, password: e.target.value }))} className="w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3.5 pr-20 outline-none transition focus:border-[#c69d2f] focus:ring-4 focus:ring-[#f5e7aa]" type={showPassword ? "text" : "password"} placeholder="Mínimo de 6 caracteres" />
                        <button type="button" onClick={() => setShowPassword((current) => !current)} className="absolute right-3 top-1/2 -translate-y-1/2 px-2 text-xs font-semibold text-[#8d6f1d]">{showPassword ? "Ocultar" : "Mostrar"}</button>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 rounded-xl border border-[#eadbb1] p-4 text-sm">
                      <input type="checkbox" checked={registerData.priceAlertsOptIn} onChange={(event) => setRegisterData((current) => ({ ...current, priceAlertsOptIn: event.target.checked }))} className="mt-1 h-4 w-4 accent-[#8d6f1d]" />
                      <span>Autoriza avisos por e-mail quando houver mudanças de preço.</span>
                    </label>
                  </div>

                  <button type="submit" disabled={loading} className="mt-7 w-full rounded-2xl bg-[#2d1d1e] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#4b2a2d] disabled:cursor-wait disabled:opacity-60">
                    {loading ? "Criando sua conta..." : "Criar minha conta"}
                  </button>
                  <p className="mt-4 text-center text-xs leading-5 text-[#806b6b]">Ao continuar, você concorda em receber informações sobre seus pedidos.</p>
                </form>
              )}
            </div>
          </section>
        ) : null}

        {status ? (
          <div className="rounded-2xl border border-[#f1df9a] bg-[#fffdf5] px-4 py-3 text-sm text-[#563d10]">
            {status}
          </div>
        ) : null}

        {session && !isAdmin ? (
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-8 shadow-sm">
            <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Permissão necessária</p>
            <h2 className="mt-2 text-2xl font-semibold">Esta área é exclusiva do administrador.</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#806b6b]">
              Sua conta de cliente está autenticada, mas não pode alterar preços, fotos ou produtos da loja.
            </p>
          </section>
        ) : null}

        {isAdmin && (
          <>
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
            <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Notificações automáticas</p>
            <h2 className="mt-2 text-2xl font-semibold">E-mail e verificação do WhatsApp</h2>
            {notificationStatus ? (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm"><strong>E-mail SMTP:</strong> {notificationStatus.configuration.email.configured ? "configurado" : "pendente"}</p>
                  <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm"><strong>WhatsApp Business:</strong> {notificationStatus.configuration.whatsapp.configured ? "configurado" : "pendente"}</p>
                  <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm"><strong>Fila:</strong> {notificationStatus.pending} pendentes · {notificationStatus.failed} falhas</p>
                </div>
                {!notificationStatus.configuration.email.configured && <p className="mt-3 text-sm text-[#806b6b]">Configure no servidor: {notificationStatus.configuration.email.missing.join(", ")}.</p>}
                {!notificationStatus.configuration.whatsapp.configured && <p className="mt-2 text-sm text-[#806b6b]">Para códigos no WhatsApp: {notificationStatus.configuration.whatsapp.missing.join(", ")}.</p>}
                {notificationStatus.failed > 0 && (
                  <div className="mt-4 rounded-2xl bg-[#fff3f0] p-4">
                    <p className="font-semibold text-[#8b3830]">Últimas falhas de envio</p>
                    {notificationStatus.latestFailures.map((failure) => (
                      <div key={failure.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6a5555]">
                        <span>{failure.channel} · {failure.template}: {failure.lastError}</span>
                        <button type="button" onClick={() => void handleRetryNotification(failure.id)} className="rounded-full border border-[#d9c074] px-3 py-1 font-semibold">Tentar novamente</button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : <p className="mt-3 text-sm text-[#806b6b]">Carregando configuração...</p>}
          </section>
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Pedidos recentes</p>
                <h2 className="mt-2 text-2xl font-semibold">Acompanhar vendas</h2>
              </div>
              <span className="rounded-full bg-[#f5e7aa] px-3 py-2 text-xs font-bold text-[#4d3411]">{orders.length} pedidos</span>
            </div>
            <div className="space-y-3">
              {orders.length === 0 ? <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm text-[#806b6b]">Ainda não existem pedidos registrados.</p> : orders.map((order) => (
                <div key={order.id} className="flex flex-col gap-3 rounded-2xl border border-[#eadbb1] p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8d6f1d]">#{order.id.slice(-8)} · {order.anonymousGift ? "Presente anônimo" : order.recipientName ? `Para ${order.recipientName}` : order.customerName}</p>
                    <p className="mt-1 text-sm text-[#806b6b]">{order.customerEmail} · {order.items.reduce((total, item) => total + item.quantity, 0)} itens · R$ {Number(order.total).toFixed(2).replace(".", ",")}{Number(order.giftFee) > 0 ? ` (inclui impressão de R$ ${Number(order.giftFee).toFixed(2).replace(".", ",")})` : ""} · {order.fulfillmentMethod === "PICKUP" ? "retirada" : "entrega"} · {order.paymentMethod ?? "pagamento pendente"}</p>
                    {order.recipientMessage && <p className="mt-2 max-w-xl rounded-xl bg-[#fff8e5] px-3 py-2 text-xs text-[#806b6b]"><strong>Mensagem:</strong> {order.recipientMessage}</p>}
                    <div className="mt-4 grid gap-3 rounded-xl bg-[#fffdf8] p-3 md:grid-cols-[190px_1fr_auto]">
                      <label className="text-xs font-semibold">Forma de pagamento
                        <select
                          value={paymentResponseDrafts[order.id]?.paymentMethod ?? order.paymentMethod ?? "PIX"}
                          onChange={(event) => setPaymentResponseDrafts((current) => ({
                            ...current,
                            [order.id]: {
                              paymentMethod: event.target.value as NonNullable<AdminOrder["paymentMethod"]>,
                              paymentInstructions: current[order.id]?.paymentInstructions ?? order.paymentInstructions ?? "",
                            },
                          }))}
                          className="mt-1 w-full rounded-lg border border-[#eadbb1] bg-white px-3 py-2 text-sm"
                        >
                          <option value="PIX">Pix</option>
                          <option value="PAYMENT_LINK">Link de pagamento</option>
                          <option value="WHATSAPP">Pagamento pelo WhatsApp</option>
                        </select>
                      </label>
                      <label className="text-xs font-semibold">Resposta e instruções para o cliente
                        <textarea
                          maxLength={2000}
                          rows={2}
                          value={paymentResponseDrafts[order.id]?.paymentInstructions ?? order.paymentInstructions ?? ""}
                          onChange={(event) => setPaymentResponseDrafts((current) => ({
                            ...current,
                            [order.id]: {
                              paymentMethod: current[order.id]?.paymentMethod ?? order.paymentMethod ?? "PIX",
                              paymentInstructions: event.target.value,
                            },
                          }))}
                          placeholder="Informe a chave Pix, link ou instruções para pagamento..."
                          className="mt-1 w-full resize-y rounded-lg border border-[#eadbb1] bg-white px-3 py-2 text-sm"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={sendingPaymentResponseFor === order.id}
                        onClick={() => void sendPaymentInstructions(order)}
                        className="self-end rounded-xl bg-[#2d1d1e] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                      >
                        {sendingPaymentResponseFor === order.id ? "Enviando..." : "Enviar ao cliente"}
                      </button>
                    </div>
                  </div>
                  <select value={order.status} onChange={(event) => updateOrderStatus(order.id, event.target.value)} className="rounded-xl border border-[#eadbb1] bg-[#fffdf8] px-3 py-2 text-sm font-semibold"><option value="PENDING">Recebido</option><option value="CONFIRMED">Confirmado</option><option value="PREPARING">Em preparo</option><option value="OUT_FOR_DELIVERY">A caminho</option><option value="DELIVERED">Entregue</option><option value="CANCELLED">Cancelado</option></select>
                </div>
              ))}
            </div>
          </section>
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Pedidos por etapa</p>
                  <h2 className="mt-2 text-2xl font-semibold">Acompanhar pedidos</h2>
                </div>
                <span className="rounded-full bg-[#f5e7aa] px-3 py-2 text-xs font-bold text-[#4d3411]">{orders.length} total</span>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {orderGroups.map((group) => {
                  const groupedOrders = orders.filter((order) => order.status === group.key);
                  return (
                    <div key={group.key} className="rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4">
                      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#8d6f1d]">{group.label}</p>
                      <p className="mt-2 text-2xl font-semibold">{groupedOrders.length}</p>
                      {groupedOrders.slice(0, 3).map((order) => (
                        <p key={order.id} className="mt-2 truncate text-xs text-[#806b6b]">#{order.id.slice(-8)} · {order.customerName}</p>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Clientes cadastrados</p>
                  <h2 className="mt-2 text-2xl font-semibold">Novos inscritos</h2>
                </div>
                <span className="rounded-full bg-[#f5e7aa] px-3 py-2 text-xs font-bold text-[#4d3411]">{customers.length} clientes</span>
              </div>
              <div className="mt-5 max-h-80 space-y-3 overflow-auto">
                {customers.length === 0 ? <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm text-[#806b6b]">Nenhum cliente cadastrado ainda.</p> : customers.map((customer) => (
                  <div key={customer.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#eadbb1] p-4">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{customer.name}</p>
                      <p className="truncate text-sm text-[#806b6b]">{customer.email}</p>
                      <p className="truncate text-xs text-[#806b6b]">WhatsApp: {customer.whatsappNumber || "não cadastrado"}{customer.whatsappVerified ? " · verificado" : ""}</p>
                      {customer.priceAlertsOptIn && <p className="text-xs font-semibold text-[#355b31]">Aceita alertas de preço por e-mail</p>}
                      <p className="mt-1 text-xs text-[#a47a16]">Cadastro em {new Date(customer.createdAt).toLocaleDateString("pt-BR")}</p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[#806b6b]">{customer._count.orders} pedidos</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Organização</p>
                <h2 className="mt-2 text-2xl font-semibold">Gerenciar categorias</h2>
                <p className="mt-2 text-sm text-[#806b6b]">Crie, renomeie ou exclua categorias sem precisar editar os produtos.</p>
              </div>
              <form onSubmit={handleCreateCategory} className="flex w-full gap-2 lg:max-w-md">
                <input
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="Nome da categoria"
                  className="min-w-0 flex-1 rounded-full border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 text-sm outline-none"
                />
                <button type="submit" className="shrink-0 rounded-full bg-[#2d1d1e] px-4 py-3 text-sm font-semibold text-white">
                  Criar
                </button>
              </form>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.length === 0 ? (
                <p className="rounded-2xl bg-[#fffdf8] px-4 py-3 text-sm text-[#806b6b]">Nenhuma categoria criada.</p>
              ) : categories.map((category) => (
                <div key={category.id} className="overflow-hidden rounded-2xl border border-[#eadbb1] bg-[#fffdf8]">
                  {category.imageUrl ? (
                    <NextImage src={category.imageUrl} alt={`Imagem da categoria ${category.name}`} width={600} height={144} unoptimized className="h-36 w-full object-cover" />
                  ) : (
                    <div className="flex h-36 items-center justify-center bg-gradient-to-br from-[#dff3d4] via-[#fff2d0] to-[#fce6e8] text-sm font-medium text-[#806b6b]">
                      Sem imagem
                    </div>
                  )}
                  <div className="p-4">
                    <p className="truncate font-semibold">{category.name}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer rounded-full bg-[#2d1d1e] px-3 py-2 text-xs font-semibold text-white">
                        Escolher imagem
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(event) => {
                            void handleCategoryImageChange(category, event.target.files?.[0]);
                            event.currentTarget.value = "";
                          }}
                        />
                      </label>
                      {category.imageUrl && (
                        <button
                          type="button"
                          onClick={() => void handleClearCategoryImage(category)}
                          className="rounded-full border border-[#eadbb1] px-3 py-2 text-xs font-semibold text-[#806b6b]"
                        >
                          Remover imagem
                        </button>
                      )}
                      {category.id.startsWith("existing-") ? null : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRenameCategory(category)}
                            className="rounded-full px-2 py-2 text-xs font-semibold text-[#8d6f1d]"
                          >
                            Renomear
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(category)}
                            className="rounded-full px-2 py-2 text-xs font-semibold text-[#b13d3d]"
                          >
                            Excluir
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Integração de catálogo</p>
                <h2 className="mt-2 text-2xl font-semibold">WhatsApp Business</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#806b6b]">
                  {whatsappCatalogStatus.configured
                    ? `Credenciais encontradas. API configurada: ${whatsappCatalogStatus.apiVersion}. Faça uma verificação antes de importar.`
                    : `Configure ${whatsappCatalogStatus.missing.join(", ") || "as credenciais do catálogo"} no ambiente seguro do backend para ativar a importação.`}
                  {" "}O token nunca é enviado nem exibido nesta tela. Produtos novos entram com estoque zero e precisam ser conferidos antes da venda. Preços e dados do produto são atualizados a cada importação; o estoque local é preservado.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handlePreviewWhatsAppCatalog()}
                  disabled={!whatsappCatalogStatus.configured || previewingWhatsAppCatalog || syncingWhatsAppCatalog}
                  className="rounded-full border border-[#2d1d1e] px-5 py-3 text-sm font-semibold text-[#2d1d1e] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {previewingWhatsAppCatalog ? "Verificando..." : "Verificar catálogo"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncWhatsAppCatalog()}
                  disabled={!whatsappCatalogStatus.configured || !whatsappCatalogPreview?.ready || syncingWhatsAppCatalog || previewingWhatsAppCatalog}
                  className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {syncingWhatsAppCatalog ? "Importando..." : "Importar produtos"}
                </button>
              </div>
            </div>
            <form onSubmit={handleSaveWhatsAppContact} className="mt-5 rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4">
              <label className="block text-sm font-semibold text-[#4c3b3d]">
                Número ou link do WhatsApp comercial
                <input
                  type="text"
                  value={storefrontSettings.whatsappPhone}
                  onChange={(event) => {
                    setStorefrontSettings((current) => ({ ...current, whatsappPhone: event.target.value }));
                    setWhatsappContactSaveMessage("");
                  }}
                  placeholder="+55 21 99999-9999 ou https://wa.me/5521999999999"
                  autoComplete="tel"
                  className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-white px-4 py-3"
                />
              </label>
              <p className="mt-2 text-xs leading-5 text-[#806b6b]">
                Salvar este contato cria o botão para abrir uma conversa; a importação do catálogo ainda exige as credenciais Meta do servidor.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={savingWhatsAppContact}
                  className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingWhatsAppContact ? "Salvando..." : "Salvar contato"}
                </button>
                {whatsappContactUrl ? (
                  <a
                    href={whatsappContactUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-[#b8d7b3] bg-[#f0f8ed] px-5 py-3 text-sm font-semibold text-[#315d36]"
                  >
                    Abrir conversa no WhatsApp
                  </a>
                ) : null}
                {whatsappContactSaveMessage ? (
                  <p role="status" className="text-sm text-[#6a5555]">{whatsappContactSaveMessage}</p>
                ) : null}
              </div>
            </form>
            <ol className="mt-5 grid gap-3 text-sm leading-6 text-[#6a5555] md:grid-cols-2">
              <li className="rounded-2xl bg-[#fffdf8] p-4"><strong>1.</strong> Tenha um catálogo de produtos no Meta Commerce Manager e copie o ID numérico do catálogo.</li>
              <li className="rounded-2xl bg-[#fffdf8] p-4"><strong>2.</strong> Crie um token de acesso no Meta for Developers com acesso de leitura ao catálogo associado ao negócio.</li>
              <li className="rounded-2xl bg-[#fffdf8] p-4"><strong>3.</strong> Configure <code>WHATSAPP_ACCESS_TOKEN</code> e <code>WHATSAPP_CATALOG_ID</code> no ambiente do backend e reinicie a API. Nunca coloque o token no frontend.</li>
              <li className="rounded-2xl bg-[#fffdf8] p-4"><strong>4.</strong> Clique em “Verificar catálogo”, corrija itens inválidos se houver e depois importe os produtos conferidos.</li>
            </ol>
            <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold text-[#8d6f1d]">
              <a href="https://business.facebook.com/commerce/" target="_blank" rel="noreferrer">Abrir Commerce Manager ↗</a>
              <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Abrir Meta for Developers ↗</a>
            </div>
            {whatsappCatalogPreview && (
              <div className="mt-5 rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4">
                <p className="font-semibold">Prévia da importação</p>
                <p className="mt-1 text-sm leading-6 text-[#6a5555]">
                  {whatsappCatalogPreview.total} no catálogo · {whatsappCatalogPreview.newProducts} novos · {whatsappCatalogPreview.updatedProducts} serão atualizados · {whatsappCatalogPreview.skippedCount} inválidos ou duplicados.
                  {whatsappCatalogPreview.ready > 0 && " A importação não altera o estoque já cadastrado."}
                </p>
                {whatsappCatalogPreview.skipped.length > 0 && (
                  <ul className="mt-3 space-y-2 text-xs text-[#8b3830]">
                    {whatsappCatalogPreview.skipped.map((item, index) => (
                      <li key={`${item.id ?? "produto"}-${index}`}>
                        {item.name || item.id || "Produto sem identificação"}: {item.reason}
                      </li>
                    ))}
                    {whatsappCatalogPreview.skippedCount > whatsappCatalogPreview.skipped.length && (
                      <li>Há mais itens ignorados; a lista está limitada para facilitar a leitura.</li>
                    )}
                  </ul>
                )}
              </div>
            )}
            {!whatsappCatalogStatus.configured && (
              <p className="mt-4 rounded-2xl bg-[#fff8e5] px-4 py-3 text-xs leading-5 text-[#806b6b]">
                A integração não está ativa até as credenciais serem configuradas no backend. <code>WHATSAPP_GRAPH_API_VERSION</code> é opcional (padrão v27.0).
              </p>
            )}
          </section>
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
            <div className="mb-5">
              <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Personalização da loja</p>
              <h2 className="mt-2 text-2xl font-semibold">Conteúdo e aparência da página principal</h2>
              <p className="mt-2 text-sm text-[#806b6b]">Altere textos, imagem de destaque, dicas e as cores principais da vitrine.</p>
            </div>
            <form onSubmit={handleSaveStorefront} className="space-y-6">
              {storefrontFieldGroups.map((group) => (
                <fieldset key={group.title}>
                  <legend className="mb-3 text-lg font-semibold">{group.title}</legend>
                  <div className="grid gap-4 md:grid-cols-2">
                    {group.fields.map(({ key, label, multiline }) => (
                      <label key={key} className={`block text-sm font-semibold text-[#4c3b3d] ${multiline ? "md:col-span-2" : ""}`}>
                        {label}
                        {multiline ? (
                          <textarea
                            value={storefrontSettings[key]}
                            onChange={(event) => setStorefrontSettings((current) => ({ ...current, [key]: event.target.value }))}
                            className="mt-2 min-h-24 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3"
                          />
                        ) : (
                          <input
                            value={storefrontSettings[key]}
                            onChange={(event) => setStorefrontSettings((current) => ({ ...current, [key]: event.target.value }))}
                            className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3"
                          />
                        )}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <fieldset>
                <legend className="mb-3 text-lg font-semibold">Dicas de cuidados</legend>
                <div className="space-y-3">
                  {storefrontSettings.careTips.map((tip, index) => (
                    <div key={tip.id} className="grid gap-3 rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
                      <label className="text-sm font-semibold text-[#4c3b3d]">
                        Dica {index + 1}
                        <textarea
                          value={tip.text}
                          maxLength={180}
                          onChange={(event) => setStorefrontSettings((current) => ({
                            ...current,
                            careTips: current.careTips.map((item) => item.id === tip.id ? { ...item, text: event.target.value } : item),
                          }))}
                          className="mt-2 min-h-20 w-full rounded-2xl border border-[#eadbb1] bg-white px-4 py-3"
                        />
                      </label>
                      <label className="text-sm font-semibold text-[#4c3b3d]">
                        Produto relacionado (opcional)
                        <select
                          value={tip.productId}
                          onChange={(event) => setStorefrontSettings((current) => ({
                            ...current,
                            careTips: current.careTips.map((item) => item.id === tip.id ? { ...item, productId: event.target.value } : item),
                          }))}
                          className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-white px-4 py-3"
                        >
                          <option value="">Sem produto relacionado</option>
                          {tip.productId && !products.some((product) => product.id === tip.productId) && (
                            <option value={tip.productId}>Produto não encontrado — remova o vínculo</option>
                          )}
                          {products.filter((product) => product.id).map((product) => (
                            <option key={product.id} value={product.id}>{product.name}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => setStorefrontSettings((current) => ({
                          ...current,
                          careTips: current.careTips.filter((item) => item.id !== tip.id),
                        }))}
                        className="rounded-full border border-[#f0c7c1] px-4 py-3 text-sm font-semibold text-[#a9433c]"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={storefrontSettings.careTips.length >= 12}
                  onClick={() => setStorefrontSettings((current) => ({
                    ...current,
                    careTips: [...current.careTips, { id: `tip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text: "", productId: "" }],
                  }))}
                  className="mt-3 rounded-full border border-[#d9c074] px-4 py-2 text-sm font-semibold text-[#6d5118] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Adicionar dica
                </button>
              </fieldset>
              <fieldset>
                <legend className="mb-3 text-lg font-semibold">Cores principais</legend>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {([
                    ["background", "Fundo da página"],
                    ["primary", "Cor principal"],
                    ["accent", "Destaque"],
                    ["accentSoft", "Destaque suave"],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-3 rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-3 text-sm font-semibold">
                      <input
                        type="color"
                        value={storefrontSettings.colors[key]}
                        onChange={(event) => setStorefrontSettings((current) => ({
                          ...current,
                          colors: { ...current.colors, [key]: event.target.value },
                        }))}
                        className="h-10 w-12 cursor-pointer rounded-lg border-0 bg-transparent"
                      />
                      <span>{label}<small className="block font-normal text-[#806b6b]">{storefrontSettings.colors[key]}</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <button type="submit" disabled={savingStorefront} className="rounded-full bg-[#2d1d1e] px-6 py-3 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">
                {savingStorefront ? "Salvando..." : "Salvar alterações da página principal"}
              </button>
              {storefrontSaveMessage && <p role="status" className="text-sm text-[#6a5555]">{storefrontSaveMessage}</p>}
            </form>
          </section>
          <section className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
            <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Entrega</p>
                <h2 className="mt-2 text-2xl font-semibold">Taxas por bairro ou rua</h2>
                <p className="mt-2 text-sm leading-6 text-[#806b6b]">
                  A taxa de uma rua específica tem prioridade sobre a taxa do bairro. O cliente verá o valor automaticamente ao informar o endereço; não há cálculo por distância.
                </p>
                <form onSubmit={handleSaveDeliveryRate} className="mt-5 space-y-3">
                  <label className="block text-sm font-semibold text-[#4c3b3d]">
                    Tipo de regra
                    <select
                      value={deliveryRateForm.matchType}
                      onChange={(event) => setDeliveryRateForm((current) => ({ ...current, matchType: event.target.value as DeliveryRate["matchType"] }))}
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3"
                    >
                      <option value="NEIGHBORHOOD">Bairro</option>
                      <option value="STREET">Rua</option>
                    </select>
                  </label>
                  <label className="block text-sm font-semibold text-[#4c3b3d]">
                    {deliveryRateForm.matchType === "STREET" ? "Nome da rua" : "Nome do bairro"}
                    <input
                      required
                      minLength={2}
                      value={deliveryRateForm.location}
                      onChange={(event) => setDeliveryRateForm((current) => ({ ...current, location: event.target.value }))}
                      placeholder={deliveryRateForm.matchType === "STREET" ? "Ex.: Rua das Flores" : "Ex.: Tijuca"}
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#4c3b3d]">
                    Taxa de entrega (R$)
                    <input
                      required
                      min="0"
                      step="0.01"
                      type="number"
                      value={deliveryRateForm.fee}
                      onChange={(event) => setDeliveryRateForm((current) => ({ ...current, fee: event.target.value }))}
                      placeholder="0,00"
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white">
                      {editingDeliveryRateId ? "Salvar alteração" : "Cadastrar taxa"}
                    </button>
                    {editingDeliveryRateId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDeliveryRateId(null);
                          setDeliveryRateForm({ location: "", matchType: "NEIGHBORHOOD", fee: "" });
                        }}
                        className="rounded-full border border-[#d9c074] px-4 py-3 text-sm font-semibold"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
              </div>
              <div>
                <h3 className="text-lg font-semibold">Taxas cadastradas</h3>
                <div className="mt-4 space-y-2">
                  {deliveryRates.length === 0 ? (
                    <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm text-[#806b6b]">
                      Nenhuma taxa definida. Cadastre uma taxa para cada bairro atendido ou para ruas específicas.
                    </p>
                  ) : deliveryRates.map((rate) => (
                    <div key={rate.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4">
                      <div>
                        <p className="font-semibold">{rate.location} <span className="text-xs font-normal text-[#806b6b]">· {rate.matchType === "STREET" ? "Rua" : "Bairro"}</span></p>
                        <p className="text-sm text-[#806b6b]">R$ {Number(rate.fee).toFixed(2).replace(".", ",")}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDeliveryRateId(rate.id);
                            setDeliveryRateForm({ location: rate.location, matchType: rate.matchType, fee: String(rate.fee) });
                          }}
                          className="rounded-full border border-[#d9c074] px-3 py-2 text-xs font-semibold"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDeliveryRate(rate)}
                          className="rounded-full bg-[#d84a4a] px-3 py-2 text-xs font-semibold text-white"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-8 border-t border-[#eadbb1] pt-6">
              <h3 className="text-lg font-semibold">Locais sem entrega</h3>
              <p className="mt-1 text-sm text-[#806b6b]">Pedidos para esses bairros ou ruas serão bloqueados. A retirada na loja continua disponível.</p>
              <form onSubmit={handleAddDeliveryExclusion} className="mt-4 grid gap-3 md:grid-cols-[180px_1fr_auto]">
                <select
                  value={deliveryExclusionForm.matchType}
                  onChange={(event) => setDeliveryExclusionForm((current) => ({ ...current, matchType: event.target.value as DeliveryExclusion["matchType"] }))}
                  className="rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3"
                >
                  <option value="NEIGHBORHOOD">Bairro</option>
                  <option value="STREET">Rua</option>
                </select>
                <input
                  required
                  minLength={2}
                  value={deliveryExclusionForm.location}
                  onChange={(event) => setDeliveryExclusionForm((current) => ({ ...current, location: event.target.value }))}
                  placeholder={deliveryExclusionForm.matchType === "STREET" ? "Nome da rua" : "Nome do bairro"}
                  className="rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3"
                />
                <button type="submit" className="rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white">Bloquear entrega</button>
              </form>
              <div className="mt-4 space-y-2">
                {deliveryExclusions.length === 0 ? (
                  <p className="rounded-2xl bg-[#fffdf8] p-4 text-sm text-[#806b6b]">Nenhum local bloqueado.</p>
                ) : deliveryExclusions.map((exclusion) => (
                  <div key={exclusion.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4">
                    <span className="font-semibold">{exclusion.location} · {exclusion.matchType === "STREET" ? "Rua" : "Bairro"}</span>
                    <button type="button" onClick={() => handleDeleteDeliveryExclusion(exclusion)} className="rounded-full bg-[#d84a4a] px-3 py-2 text-xs font-semibold text-white">Remover</button>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Produtos</p>
                  <h2 className="mt-2 text-2xl font-semibold">Atualizar catálogo</h2>
                </div>
                <button
                  onClick={() => {
                    setForm(EMPTY_PRODUCT);
                    setEditingId(null);
                    setCategorySearch("");
                    setCategoryMenuOpen(false);
                  }}
                  className="rounded-full border border-[#d9c074] bg-white px-3 py-2 text-sm font-semibold text-[#2d1d1e]"
                >
                  Novo produto
                </button>
              </div>

              <form onSubmit={handleSubmitProduct} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="text-sm font-medium text-[#4c3b3d]">
                    Nome
                    <input
                      value={form.name}
                      onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                    />
                  </label>

                  <label className="text-sm font-medium text-[#4c3b3d]">
                    Categoria
                    <div className="relative mt-2">
                      <input
                        value={categorySearch}
                        onFocus={() => setCategoryMenuOpen(true)}
                        onChange={(event) => {
                          const value = event.target.value;
                          setCategorySearch(value);
                          setCategoryMenuOpen(true);
                          setForm((current) => ({ ...current, category: "" }));
                        }}
                        placeholder="Pesquisar ou digitar categoria"
                        className="w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 pr-10 outline-none"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        onClick={() => setCategoryMenuOpen((current) => !current)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8d6f1d]"
                        aria-label="Mostrar categorias"
                      >
                        ▾
                      </button>
                      {categoryMenuOpen ? (
                        <div className="absolute z-20 mt-2 max-h-52 w-full overflow-auto rounded-2xl border border-[#eadbb1] bg-white p-2 shadow-xl">
                          {categories
                            .filter((category) => category.name.toLowerCase().includes(categorySearch.toLowerCase()))
                            .map((category) => (
                              <button
                                type="button"
                                key={category.id}
                                onClick={() => {
                                  setForm((current) => ({ ...current, category: category.name }));
                                  setCategorySearch(category.name);
                                  setCategoryMenuOpen(false);
                                }}
                                className="block w-full rounded-xl px-3 py-2 text-left hover:bg-[#fff7d9]"
                              >
                                {category.name}
                              </button>
                            ))}
                          {categorySearch.trim().length >= 2 &&
                            !categories.some((category) => category.name.toLowerCase() === categorySearch.trim().toLowerCase()) ? (
                            <button
                              type="button"
                              onClick={() => {
                                setForm((current) => ({ ...current, category: categorySearch.trim() }));
                                setCategoryMenuOpen(false);
                              }}
                              className="mt-1 block w-full rounded-xl bg-[#f5e7aa] px-3 py-2 text-left font-semibold"
                            >
                              Usar &quot;{categorySearch.trim()}&quot; como nova categoria
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <span className="mt-2 block text-xs text-[#806b6b]">Selecione uma categoria existente ou use uma nova.</span>
                  </label>
                </div>

                <label className="block text-sm font-medium text-[#4c3b3d]">
                  Descrição
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))}
                    className="mt-2 min-h-[110px] w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                  />
                </label>

                <div className="grid gap-4 md:grid-cols-3">
                  <label className="text-sm font-medium text-[#4c3b3d]">
                    Preço
                    <input
                      required
                      value={form.price}
                      onChange={(e) => setForm((current) => ({ ...current, price: Number(e.target.value) }))}
                      type="number"
                      step="0.01"
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                    />
                  </label>

                  <label className="text-sm font-medium text-[#4c3b3d]">
                    Estoque
                    <input
                      value={form.stock}
                      onChange={(e) => setForm((current) => ({ ...current, stock: Number(e.target.value) }))}
                      type="number"
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                    />
                  </label>

                  <label className="text-sm font-medium text-[#4c3b3d]">
                    Imagem
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handleImageChange(e.target.files?.[0])}
                      className="mt-2 block w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-3 py-2.5 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#f5e7aa] file:px-3 file:py-2 file:font-semibold"
                    />
                    <input
                      type="url"
                      placeholder="Ou cole uma URL pública"
                      value={form.imageUrl?.startsWith("data:") ? "" : form.imageUrl ?? ""}
                      onChange={(e) => setForm((current) => ({ ...current, imageUrl: e.target.value }))}
                      className="mt-2 w-full rounded-2xl border border-[#eadbb1] bg-[#fffdf8] px-4 py-3 outline-none"
                    />
                    <span className="mt-2 block text-xs text-[#806b6b]">No celular, escolha uma foto ou abra a câmera. A imagem é reduzida antes do envio.</span>
                  </label>
                </div>

                {form.imageUrl ? (
                  <div className="rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#8d6f1d]">Pré-visualização</p>
                    <NextImage src={form.imageUrl} alt="Pré-visualização do produto" width={400} height={128} unoptimized className="h-32 w-full rounded-xl object-contain" />
                  </div>
                ) : null}

                <button
                  type="submit"
                  className="w-full rounded-full bg-[#2d1d1e] px-5 py-3 text-sm font-semibold text-white"
                >
                  {editingId ? "Salvar alterações" : "Cadastrar produto"}
                </button>
              </form>
            </div>

            <div className="rounded-[28px] border border-[#ebd8a2] bg-white p-6 shadow-sm">
              <p className="text-sm font-bold uppercase tracking-[0.22em] text-[#8d6f1d]">Lista</p>
              <h2 className="mt-2 text-2xl font-semibold">Catalogados</h2>

              <div className="mt-5 space-y-4">
                {products.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#eadbb1] bg-[#fffdf8] p-5 text-sm text-[#5d4a4d]">
                    Nenhum produto cadastrado.
                  </div>
                ) : (
                  products.map((product) => (
                    <article key={product.id ?? product.name} className="rounded-2xl border border-[#eadbb1] bg-[#fffdf8] p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-semibold">{product.name}</h3>
                          {product.imageUrl ? <NextImage src={product.imageUrl} alt="" width={80} height={80} unoptimized className="mt-3 h-20 w-20 rounded-xl object-cover" /> : null}
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#8a6a2d]">{product.category}</p>
                          <p className="mt-2 text-sm text-[#56484b]">{product.description}</p>
                          <div className="mt-3 flex gap-3 text-sm text-[#3a2d2e]">
                            <span>R$ {Number(product.price).toFixed(2)}</span>
                            <span>Estoque: {product.stock}</span>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => handleEdit(product)}
                            className="rounded-full border border-[#d9c074] bg-white px-3 py-2 text-xs font-semibold text-[#2d1d1e]"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => handleDelete(product.id)}
                            className="rounded-full bg-[#d84a4a] px-3 py-2 text-xs font-semibold text-white"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
          </>
        )}
      </div>
    </main>
  );
}
