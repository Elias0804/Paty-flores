import { Router } from "express";
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/index.js";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { calculateShipping, findDeliveryExclusion } from "../utils/shipping.js";
import { getRouteId } from "../utils/route-param.js";
import { defaultStorefront, parseStorefrontSettings } from "../utils/storefront-settings.js";
import { getOrderAllocationError } from "../utils/order-allocation.js";
import { getMessagePrintingFee } from "../utils/message-printing-fee.js";
import { enqueueOrderConfirmation, enqueueOrderPaymentInstructions } from "../services/notification.service.js";

const router = Router();
type ProductRecord = { id: string; name: string; price: Prisma.Decimal; stock: number };

class InsufficientStockError extends Error {
  statusCode = 409;

  constructor(productName: string) {
    super(`Estoque insuficiente para ${productName}.`);
  }
}

class OrderStatusConflictError extends Error {
  statusCode = 409;
}

const orderSchema = z.object({
  items: z.array(z.object({ productId: z.string().min(1), quantity: z.coerce.number().int().min(1) })).min(1),
  recipients: z.array(z.object({
    addressId: z.string().min(1),
    items: z.array(z.object({ productId: z.string().min(1), quantity: z.coerce.number().int().min(1) })).min(1),
    gift: z.boolean(),
    recipientMessage: z.string().trim().max(500).optional(),
    anonymousGift: z.boolean().optional(),
  })).min(1).optional(),
  customerName: z.string().min(2),
  customerEmail: z.email().transform((email) => email.trim().toLowerCase()),
  phone: z.string().min(8),
  fulfillmentMethod: z.enum(["DELIVERY", "PICKUP"]).default("DELIVERY"),
  address: z.string().min(3).optional(),
  addressNumber: z.string().min(1).optional(),
  neighborhood: z.string().min(2).optional(),
  city: z.string().trim().refine((city) => city.toLocaleLowerCase("pt-BR") === "rio de janeiro", {
    message: "Atendemos somente endereços na cidade do Rio de Janeiro.",
  }).transform(() => "Rio de Janeiro").optional(),
  state: z.literal("RJ").default("RJ"),
  postalCode: z.string().min(5).optional(),
  deliveryDate: z.iso.date().optional(),
  paymentMethod: z.enum(["PIX", "WHATSAPP", "PAYMENT_LINK"]),
  addressId: z.string().optional(),
}).superRefine((data, context) => {
  if (data.recipients && data.fulfillmentMethod !== "DELIVERY") {
    context.addIssue({ code: "custom", message: "A seleção de destinatários está disponível somente para entregas." });
  }
  for (const recipient of data.recipients ?? []) {
    if (!recipient.gift && (recipient.recipientMessage?.trim() || recipient.anonymousGift)) {
      context.addIssue({ code: "custom", message: "Opções de presente exigem que o envio seja marcado como presente." });
      break;
    }
  }
});

const orderInclude = { items: true, user: { select: { id: true, name: true, email: true } } } as const;

function isOnlineOrderingOpen() {
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date()));
  return hour >= 8 && hour < 17;
}

router.post("/", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!isOnlineOrderingOpen()) {
      return res.status(403).json({ message: "Os pedidos online são recebidos das 8h às 17h, horário de Brasília. A loja física funciona 24 horas." });
    }
    const data = orderSchema.parse(req.body);
    if (data.recipients) {
      const allocationError = getOrderAllocationError(data.items, data.recipients);
      if (allocationError) return res.status(422).json({ message: allocationError });
      const expectedQuantities = new Map<string, number>();
      for (const item of data.items) {
        expectedQuantities.set(item.productId, item.quantity);
      }

      const addressIds = data.recipients.map((recipient) => recipient.addressId);
      const allocatedItems = new Map<string, Map<string, number>>();
      for (const recipient of data.recipients) {
        const recipientItems = new Map<string, number>();
        for (const item of recipient.items) {
          recipientItems.set(item.productId, item.quantity);
        }
        allocatedItems.set(recipient.addressId, recipientItems);
      }

      const addresses = await prisma.address.findMany({
        where: { id: { in: addressIds }, userId: req.user!.id },
      });
      if (addresses.length !== addressIds.length) {
        return res.status(404).json({ message: "Um ou mais endereços não foram encontrados." });
      }
      const productIds = Array.from(expectedQuantities.keys());
      const products = await prisma.product.findMany({ where: { id: { in: productIds } } }) as ProductRecord[];
      if (products.length !== productIds.length) {
        return res.status(404).json({ message: "Um ou mais produtos não foram encontrados." });
      }

      const addressMap = new Map(addresses.map((address) => [address.id, address]));
      const productMap = new Map(products.map((product) => [product.id, product]));
      const preparedRecipients: {
        address: (typeof addresses)[number];
        lineItems: { product: ProductRecord; quantity: number }[];
        subtotal: number;
        deliveryFee: number;
        giftFee: number;
        recipientMessage: string | null;
        anonymousGift: boolean;
      }[] = [];
      for (const recipient of data.recipients) {
        const address = addressMap.get(recipient.addressId)!;
        const recipientItems = allocatedItems.get(recipient.addressId)!;
        const lineItems = Array.from(recipientItems, ([productId, quantity]) => ({
          product: productMap.get(productId)!,
          quantity,
        }));
        const subtotal = lineItems.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
        const exclusion = await findDeliveryExclusion(address.neighborhood, address.street);
        if (exclusion) {
          return res.status(422).json({ message: `Não realizamos entregas para ${exclusion.location}. Escolha outro endereço ou fale com a equipe.` });
        }
        const shipping = await calculateShipping(address.neighborhood, address.street);
        if (!shipping) {
          return res.status(422).json({ message: `Ainda não há taxa cadastrada para o endereço de ${address.recipientName}. Fale com a loja para confirmar a entrega.` });
        }
        const recipientMessage = recipient.gift ? recipient.recipientMessage?.trim() || null : null;
        preparedRecipients.push({
          address,
          lineItems,
          subtotal,
          deliveryFee: shipping.fee,
          giftFee: getMessagePrintingFee(recipientMessage),
          recipientMessage,
          anonymousGift: recipient.gift && (recipient.anonymousGift ?? false),
        });
      }

      const orderGroupId = randomUUID();
      const orders = await prisma.$transaction(async (transaction) => {
        for (const [productId, quantity] of expectedQuantities) {
          const product = productMap.get(productId)!;
          const stockUpdate = await transaction.product.updateMany({
            where: { id: productId, stock: { gte: quantity } },
            data: { stock: { decrement: quantity } },
          });
          if (stockUpdate.count !== 1) throw new InsufficientStockError(product.name);
        }
        const createdOrders = [];
        for (const recipient of preparedRecipients) {
          const createdOrder = await transaction.order.create({
            data: {
              userId: req.user!.id,
              customerName: data.customerName,
              customerEmail: data.customerEmail,
              phone: data.phone,
              fulfillmentMethod: "DELIVERY",
              address: recipient.address.street,
              addressNumber: recipient.address.number,
              neighborhood: recipient.address.neighborhood,
              city: recipient.address.city,
              postalCode: recipient.address.postalCode,
              recipientName: recipient.address.recipientName,
              recipientMessage: recipient.recipientMessage,
              anonymousGift: recipient.anonymousGift,
              giftFee: recipient.giftFee,
              orderGroupId,
              deliveryDate: data.deliveryDate ? new Date(`${data.deliveryDate}T12:00:00`) : null,
              paymentMethod: data.paymentMethod,
              subtotal: recipient.subtotal,
              deliveryFee: recipient.deliveryFee,
              total: recipient.subtotal + Number(recipient.deliveryFee) + recipient.giftFee,
              items: { create: recipient.lineItems.map(({ product, quantity }) => ({
                productId: product.id,
                name: product.name,
                price: product.price,
                quantity,
              })) },
            },
            include: orderInclude,
          });
          await enqueueOrderConfirmation(transaction, createdOrder);
          createdOrders.push(createdOrder);
        }
        return createdOrders;
      });
      return res.status(201).json({ orders });
    }
    const storefrontRecord = await prisma.storeSettings.findUnique({ where: { id: "store" } });
    const settings = storefrontRecord ? parseStorefrontSettings(storefrontRecord.content) : defaultStorefront;
    let savedAddress = null;
    if (data.fulfillmentMethod === "DELIVERY") {
      if (!data.address || !data.addressNumber || !data.neighborhood || !data.city || !data.postalCode) {
        return res.status(422).json({ message: "Preencha rua, número, bairro, cidade e CEP para receber por entrega." });
      }
      const userAddresses = await prisma.address.findMany({ where: { userId: req.user!.id } });
      const normalizeAddressPart = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
      savedAddress = data.addressId
        ? userAddresses.find((address) => address.id === data.addressId) ?? null
        : userAddresses.find((address) =>
          normalizeAddressPart(address.street) === normalizeAddressPart(data.address!)
          && normalizeAddressPart(address.number) === normalizeAddressPart(data.addressNumber!)
          && normalizeAddressPart(address.neighborhood) === normalizeAddressPart(data.neighborhood!)
          && normalizeAddressPart(address.city) === normalizeAddressPart(data.city!)
          && address.postalCode.replace(/\D/g, "") === data.postalCode!.replace(/\D/g, "")
        ) ?? null;
      if (data.addressId && !savedAddress) return res.status(404).json({ message: "Endereço não encontrado." });
    }
    const productIds = data.items.map((item) => item.productId);
    const products = await prisma.product.findMany({ where: { id: { in: productIds } } }) as ProductRecord[];

    if (products.length !== new Set(productIds).size) {
      return res.status(404).json({ message: "Um ou mais produtos não foram encontrados." });
    }

    const productMap = new Map(products.map((product) => [product.id, product]));
    const lineItems = data.items.map((item) => {
      const product = productMap.get(item.productId)!;
      return { product, quantity: item.quantity };
    });

    const subtotal = lineItems.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
    const recipientMessage = data.fulfillmentMethod === "DELIVERY"
      ? savedAddress?.recipientMessage?.trim() || null
      : null;
    const giftFee = getMessagePrintingFee(recipientMessage);
    const shippingAddress = data.fulfillmentMethod === "PICKUP"
      ? {
        street: `${settings.storeAddress}${settings.storeAddressReference ? ` (${settings.storeAddressReference})` : ""}`,
        number: "Loja física",
        complement: null,
        neighborhood: "Tijuca",
        city: "Rio de Janeiro",
        state: "RJ",
        postalCode: "20540092",
      }
      : {
        street: savedAddress?.street ?? data.address!,
        number: savedAddress?.number ?? data.addressNumber!,
        complement: savedAddress?.complement,
        neighborhood: savedAddress?.neighborhood ?? data.neighborhood!,
        city: savedAddress?.city ?? data.city!,
        state: savedAddress?.state ?? data.state,
        postalCode: savedAddress?.postalCode ?? data.postalCode!,
      };
    let deliveryFee = 0;
    if (data.fulfillmentMethod === "DELIVERY") {
      const exclusion = await findDeliveryExclusion(shippingAddress.neighborhood, shippingAddress.street);
      if (exclusion) {
        return res.status(422).json({ message: `Não realizamos entregas para ${exclusion.location}. Escolha a retirada na loja ou fale com a equipe.` });
      }
      const shipping = await calculateShipping(shippingAddress.neighborhood, shippingAddress.street);
      if (!shipping) {
        return res.status(422).json({ message: "Ainda não há taxa cadastrada para este bairro ou rua. Fale com a loja para confirmar a entrega." });
      }
      deliveryFee = shipping.fee;
    }
    const order = await prisma.$transaction(async (transaction) => {
      for (const item of lineItems) {
        const stockUpdate = await transaction.product.updateMany({
          where: { id: item.product.id, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        if (stockUpdate.count !== 1) throw new InsufficientStockError(item.product.name);
      }
      const createdOrder = await transaction.order.create({
        data: {
          userId: req.user!.id,
          customerName: data.customerName,
          customerEmail: data.customerEmail,
          phone: data.phone,
          fulfillmentMethod: data.fulfillmentMethod,
          address: shippingAddress.street,
          addressNumber: shippingAddress.number,
          neighborhood: shippingAddress.neighborhood,
          city: shippingAddress.city,
          postalCode: shippingAddress.postalCode,
          recipientName: savedAddress?.recipientName ?? null,
          paymentMethod: data.paymentMethod,
          recipientMessage,
          anonymousGift: data.fulfillmentMethod === "DELIVERY" ? savedAddress?.anonymousGift ?? false : false,
          giftFee,
          deliveryDate: data.deliveryDate ? new Date(`${data.deliveryDate}T12:00:00`) : null,
          subtotal,
          deliveryFee,
          total: subtotal + deliveryFee + giftFee,
          items: { create: lineItems.map(({ product, quantity }) => ({ productId: product.id, name: product.name, price: product.price, quantity })) },
        },
        include: orderInclude,
      });
      await enqueueOrderConfirmation(transaction, createdOrder);
      return createdOrder;
    });

    return res.status(201).json(order);
  } catch (error) {
    next(error);
  }
});

router.get("/mine", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const orders = await prisma.order.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, include: orderInclude });
    return res.json(orders);
  } catch (error) {
    next(error);
  }
});


router.get("/:id", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const order = await prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });

    if (!order || (req.user!.role !== "ADMIN" && order.userId !== req.user!.id)) {
      return res.status(404).json({ message: "Pedido não encontrado." });
    }

    if (!order.orderGroupId) return res.json(order);
    const relatedOrders = await prisma.order.findMany({
      where: { userId: order.userId, orderGroupId: order.orderGroupId },
      orderBy: { createdAt: "asc" },
      include: orderInclude,
    });
    return res.json({ ...order, relatedOrders });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/payment-instructions", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;
    const data = z.object({
      paymentMethod: z.enum(["PIX", "WHATSAPP", "PAYMENT_LINK"]),
      paymentInstructions: z.string().trim().min(1).max(2000),
    }).parse(req.body);
    const currentOrder = await prisma.order.findUnique({
      where: { id },
      select: { id: true, customerName: true, customerEmail: true },
    });
    if (!currentOrder) return res.status(404).json({ message: "Pedido não encontrado." });

    const order = await prisma.$transaction(async (transaction) => {
      const updatedOrder = await transaction.order.update({
        where: { id },
        data,
      });
      await enqueueOrderPaymentInstructions(transaction, {
        id: updatedOrder.id,
        customerName: currentOrder.customerName,
        customerEmail: currentOrder.customerEmail,
        paymentMethod: data.paymentMethod,
        paymentInstructions: data.paymentInstructions,
      });
      return transaction.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    });
    return res.json(order);
  } catch (error) {
    return next(error);
  }
});


router.get("/", requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const orders = await prisma.order.findMany({ orderBy: { createdAt: "desc" }, include: orderInclude });
    return res.json(orders);
  } catch (error) {
    next(error);
  }
});


router.patch("/:id/status", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const status = z.object({
      status: z.enum([
        "PENDING",
        "CONFIRMED",
        "PREPARING",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
      ]),
    }).parse(req.body);

    const order = await prisma.$transaction(async (transaction) => {
      const currentOrder = await transaction.order.findUnique({
        where: { id },
        select: { status: true },
      });
      if (!currentOrder) throw new OrderStatusConflictError("Pedido não encontrado.");
      if (currentOrder.status === "CANCELLED" && status.status !== "CANCELLED") {
        throw new OrderStatusConflictError("Um pedido cancelado não pode ser reaberto.");
      }
      if (currentOrder.status === "DELIVERED" && status.status === "CANCELLED") {
        throw new OrderStatusConflictError("Um pedido entregue não pode ser cancelado.");
      }

      if (currentOrder.status !== status.status) {
        const updated = await transaction.order.updateMany({
          where: { id, status: currentOrder.status },
          data: { status: status.status },
        });
        if (updated.count !== 1) {
          throw new OrderStatusConflictError("O pedido foi alterado por outra operação. Atualize a página e tente novamente.");
        }
      }

      if (currentOrder.status !== "CANCELLED" && status.status === "CANCELLED") {
        const items = await transaction.orderItem.findMany({
          where: { orderId: id },
          select: { productId: true, quantity: true },
        });
        for (const item of items) {
          await transaction.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      return transaction.order.findUniqueOrThrow({
        where: { id },
        include: orderInclude,
      });
    });

    return res.json(order);
  } catch (error) {
    return next(error);
  }
});


export default router;
