import nodemailer from "nodemailer";
import { Prisma } from "../../generated/prisma/index.js";
import { prisma } from "../lib/prisma.js";

type NotificationPayload = Prisma.InputJsonObject;

const DEFAULT_GRAPH_API_VERSION = "v27.0";
const MAX_ATTEMPTS = 5;

function requiredEnvironmentValue(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Configure ${name} no ambiente do backend.`);
  return value;
}

export function getNotificationConfiguration() {
  const emailMissing = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"]
    .filter((name) => !process.env[name]?.trim());
  const whatsappMissing = ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_AUTH_TEMPLATE_NAME", "WHATSAPP_ACCESS_TOKEN"]
    .filter((name) => !process.env[name]?.trim());
  return {
    email: { configured: emailMissing.length === 0, missing: emailMissing },
    whatsapp: { configured: whatsappMissing.length === 0, missing: whatsappMissing },
  };
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character]!);
}

function emailContent(template: string, payload: NotificationPayload) {
  if (template === "verification-code") {
    const code = escapeHtml(payload.code);
    const purpose = payload.purpose === "PASSWORD_RESET" ? "redefinir sua senha" : "confirmar seu WhatsApp";
    return {
      subject: "Seu código de segurança | Paty Flores",
      text: `Use o código ${code} para ${purpose}. Ele expira em 10 minutos. Se você não solicitou este código, ignore esta mensagem.`,
      html: `<div style="font-family:Arial,sans-serif;color:#2d1d1e;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:24px">Paty Flores</h1><p>Use este código para ${purpose}:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</p><p>O código expira em 10 minutos. Se você não solicitou, ignore esta mensagem.</p></div>`,
    };
  }
  if (template === "order-confirmation") {
    const name = escapeHtml(payload.customerName);
    const orderId = escapeHtml(payload.orderId);
    const total = escapeHtml(payload.total);
    const fulfillment = escapeHtml(payload.fulfillment);
    const contact = escapeHtml(payload.phone);
    const address = escapeHtml(payload.address);
    const paymentMethod = escapeHtml(payload.paymentMethod);
    const items = Array.isArray(payload.items)
      ? payload.items.map((item) => {
        const detail = typeof item === "object" && item !== null ? item as Prisma.InputJsonObject : {};
        return `${String(detail.quantity ?? "")}x ${String(detail.name ?? "")} — ${String(detail.price ?? "")}`;
      })
      : [];
    const itemsHtml = items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    return {
      subject: `Pedido ${orderId} recebido | Paty Flores`,
      text: `Olá, ${name}! Recebemos seu pedido ${orderId}.\n${items.join("\n")}\nTotal: ${total}\nModalidade: ${fulfillment}\nContato: ${contact}\nEndereço: ${address}\nPagamento: ${paymentMethod}\nNossa equipe entrará em contato para confirmar o pagamento.`,
      html: `<div style="font-family:Arial,sans-serif;color:#2d1d1e;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:24px">Pedido recebido</h1><p>Olá, ${name}! Recebemos seu pedido <strong>${orderId}</strong>.</p><ul>${itemsHtml}</ul><p>Total: <strong>${total}</strong><br>Modalidade: ${fulfillment}<br>Contato: ${contact}<br>Endereço: ${address}<br>Pagamento: ${paymentMethod}</p><p>Nossa equipe entrará em contato para confirmar o pagamento. Obrigado por escolher a Paty Flores.</p></div>`,
    };
  }
  if (template === "order-payment-instructions") {
    const name = escapeHtml(payload.customerName);
    const orderId = escapeHtml(payload.orderId);
    const paymentMethod = escapeHtml(payload.paymentMethod);
    const instructions = escapeHtml(payload.paymentInstructions);
    return {
      subject: `Pagamento do pedido ${String(payload.orderId ?? "")} | Paty Flores`,
      text: `Olá, ${String(payload.customerName ?? "")}! Seguem as instruções de pagamento do pedido ${String(payload.orderId ?? "")}.\nForma de pagamento: ${String(payload.paymentMethod ?? "")}\n\n${String(payload.paymentInstructions ?? "")}`,
      html: `<div style="font-family:Arial,sans-serif;color:#2d1d1e;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:24px">Instruções de pagamento</h1><p>Olá, ${name}! Seguem as instruções de pagamento do pedido <strong>${orderId}</strong>.</p><p>Forma de pagamento: <strong>${paymentMethod}</strong></p><p style="white-space:pre-wrap">${instructions}</p></div>`,
    };
  }
  if (template === "price-change") {
    const name = escapeHtml(payload.name);
    const oldPrice = escapeHtml(payload.oldPrice);
    const newPrice = escapeHtml(payload.newPrice);
    const productUrl = escapeHtml(payload.productUrl);
    return {
      subject: `Atualização de preço: ${String(payload.name ?? "produto")} | Paty Flores`,
      text: `O preço de ${String(payload.name ?? "um produto")} mudou de ${String(payload.oldPrice ?? "")} para ${String(payload.newPrice ?? "")}. Veja o catálogo: ${String(payload.productUrl ?? "")}`,
      html: `<div style="font-family:Arial,sans-serif;color:#2d1d1e;max-width:560px;margin:auto;padding:28px"><h1 style="font-size:24px">Atualização no catálogo</h1><p>O preço de <strong>${name}</strong> foi atualizado.</p><p>Antes: ${oldPrice}<br>Agora: <strong>${newPrice}</strong></p><p><a href="${productUrl}" style="color:#8d6f1d">Ver o catálogo</a></p><p>Você recebe este aviso porque autorizou notificações sobre mudanças de preços.</p></div>`,
    };
  }
  throw new Error(`Modelo de e-mail não reconhecido: ${template}.`);
}

async function sendEmail(recipient: string, template: string, payload: NotificationPayload) {
  const transporter = nodemailer.createTransport({
    host: requiredEnvironmentValue("SMTP_HOST"),
    port: Number(requiredEnvironmentValue("SMTP_PORT")),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: requiredEnvironmentValue("SMTP_USER"),
      pass: requiredEnvironmentValue("SMTP_PASSWORD"),
    },
  });
  const content = emailContent(template, payload);
  await transporter.sendMail({
    from: requiredEnvironmentValue("SMTP_FROM"),
    to: recipient,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}

async function sendWhatsAppTemplate(recipient: string, template: string, payload: NotificationPayload) {
  if (template !== "verification-code") {
    throw new Error("O WhatsApp está habilitado apenas para códigos de verificação.");
  }
  const phoneNumberId = requiredEnvironmentValue("WHATSAPP_PHONE_NUMBER_ID");
  const accessToken = requiredEnvironmentValue("WHATSAPP_ACCESS_TOKEN");
  const templateName = requiredEnvironmentValue("WHATSAPP_AUTH_TEMPLATE_NAME");
  const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || DEFAULT_GRAPH_API_VERSION;
  if (!/^v\d+\.\d+$/.test(apiVersion)) throw new Error("WHATSAPP_GRAPH_API_VERSION deve estar no formato vNN.N.");
  const code = String(payload.code ?? "");
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: recipient.replace(/\D/g, ""),
      type: "template",
      template: {
        name: templateName,
        language: { code: process.env.WHATSAPP_AUTH_TEMPLATE_LANGUAGE?.trim() || "pt_BR" },
        components: [
          { type: "body", parameters: [{ type: "text", text: code }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
        ],
      },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`A API do WhatsApp não aceitou a mensagem (HTTP ${response.status}). Confira o modelo aprovado, o número e as permissões.`);
  }
}

async function dispatchOutboxItem(item: {
  id: string;
  channel: "EMAIL" | "WHATSAPP";
  recipient: string;
  template: string;
  payload: unknown;
  attempts: number;
}) {
  try {
    const payload = typeof item.payload === "object" && item.payload !== null
      ? item.payload as Prisma.InputJsonObject
      : {};
    if (item.template === "verification-code") {
      const expiresAt = Date.parse(String(payload.expiresAt ?? ""));
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        await prisma.notificationOutbox.update({
          where: { id: item.id },
          data: { status: "FAILED", attempts: MAX_ATTEMPTS, lockedAt: null, lastError: "Código expirado antes do envio.", payload: {} },
        });
        return;
      }
    }
    if (item.channel === "EMAIL") await sendEmail(item.recipient, item.template, payload);
    else await sendWhatsAppTemplate(item.recipient, item.template, payload);
    await prisma.notificationOutbox.update({
      where: { id: item.id },
      data: { status: "SENT", sentAt: new Date(), lockedAt: null, payload: {} },
    });
  } catch (error) {
    const attempts = item.attempts + 1;
    const message = error instanceof Error ? error.message : "Falha desconhecida no envio.";
    await prisma.notificationOutbox.update({
      where: { id: item.id },
      data: {
        status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
        attempts,
        availableAt: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000),
        lockedAt: null,
        lastError: message.slice(0, 1000),
      },
    });
    console.error(`Notification ${item.id} failed: ${message}`);
  }
}

let workerRunning = false;
let workerStarted = false;

async function processNextOutboxItem() {
  if (workerRunning) return;
  workerRunning = true;
  try {
    const now = new Date();
    const staleLock = new Date(now.getTime() - 10 * 60_000);
    const item = await prisma.notificationOutbox.findFirst({
      where: {
        OR: [
          { status: "PENDING", availableAt: { lte: now } },
          { status: "PROCESSING", lockedAt: { lt: staleLock } },
        ],
      },
      orderBy: [{ availableAt: "asc" }, { createdAt: "asc" }],
    });
    if (!item) return;
    const claimed = await prisma.notificationOutbox.updateMany({
      where: {
        id: item.id,
        OR: [
          { status: "PENDING", availableAt: { lte: now } },
          { status: "PROCESSING", lockedAt: { lt: staleLock } },
        ],
      },
      data: { status: "PROCESSING", lockedAt: now },
    });
    if (claimed.count !== 1) return;
    await dispatchOutboxItem(item);
  } catch (error) {
    console.error("Notification worker failed:", error);
  } finally {
    workerRunning = false;
  }
}

export function startNotificationWorker() {
  if (workerStarted) return;
  workerStarted = true;
  setInterval(() => void processNextOutboxItem(), 5_000);
  void processNextOutboxItem();
}

export async function enqueueNotification(
  channel: "EMAIL" | "WHATSAPP",
  recipient: string,
  template: string,
  payload: NotificationPayload,
) {
  return prisma.notificationOutbox.create({
    data: { channel, recipient, template, payload },
  });
}

export async function enqueueOrderConfirmation(
  transaction: Prisma.TransactionClient,
  order: {
    id: string;
    customerName: string;
    customerEmail: string;
    total: unknown;
    fulfillmentMethod: "DELIVERY" | "PICKUP";
    phone: string;
    address: string;
    addressNumber: string;
    neighborhood: string;
    items: { name: string; quantity: number; price: unknown }[];
    paymentMethod: string;
  },
) {
  const recipients = new Set([order.customerEmail.trim().toLowerCase()]);
  const storeEmail = process.env.STORE_NOTIFICATION_EMAIL?.trim().toLowerCase();
  if (storeEmail) recipients.add(storeEmail);
  const payload = {
    orderId: order.id,
    customerName: order.customerName,
    total: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(order.total)),
    fulfillment: order.fulfillmentMethod === "PICKUP" ? "retirada na loja" : "entrega",
    phone: order.phone,
    address: order.fulfillmentMethod === "PICKUP"
      ? order.address
      : `${order.address}, ${order.addressNumber}, ${order.neighborhood}`,
    paymentMethod: order.paymentMethod,
    items: order.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      price: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(item.price)),
    })),
  };
  await transaction.notificationOutbox.createMany({
    data: [...recipients].map((recipient) => ({ channel: "EMAIL" as const, recipient, template: "order-confirmation", payload })),
  });
}

export async function enqueueOrderPaymentInstructions(
  transaction: Prisma.TransactionClient,
  order: {
    id: string;
    customerName: string;
    customerEmail: string;
    paymentMethod: string;
    paymentInstructions: string;
  },
) {
  const paymentMethod = order.paymentMethod === "PIX" ? "Pix"
    : order.paymentMethod === "PAYMENT_LINK" ? "Link de pagamento"
      : "Pagamento pelo WhatsApp";
  await transaction.notificationOutbox.create({
    data: {
      channel: "EMAIL",
      recipient: order.customerEmail,
      template: "order-payment-instructions",
      payload: {
        orderId: order.id,
        customerName: order.customerName,
        paymentMethod,
        paymentInstructions: order.paymentInstructions,
      },
    },
  });
}

export async function enqueuePriceChangeNotifications(
  transaction: Prisma.TransactionClient,
  product: { id: string; name: string; oldPrice: number; newPrice: number },
) {
  if (product.oldPrice === product.newPrice) return 0;
  const customers = await transaction.user.findMany({
    where: { role: "CUSTOMER", priceAlertsOptIn: true },
    select: { email: true },
  });
  if (!customers.length) return 0;
  const baseUrl = process.env.FRONTEND_URL?.trim() || "http://localhost:3001";
  const payload = {
    name: product.name,
    oldPrice: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(product.oldPrice),
    newPrice: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(product.newPrice),
    productUrl: `${baseUrl.replace(/\/+$/, "")}/#ofertas`,
  };
  await transaction.notificationOutbox.createMany({
    data: customers.map(({ email }) => ({
      channel: "EMAIL" as const,
      recipient: email,
      template: "price-change",
      payload,
    })),
  });
  return customers.length;
}
