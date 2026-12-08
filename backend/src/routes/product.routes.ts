import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { getRouteId } from "../utils/route-param.js";
import { enqueuePriceChangeNotifications } from "../services/notification.service.js";

const router = Router();

const productSchema = z.object({
  name: z.string().min(2),
  description: z.string().min(5),
  price: z.coerce.number().positive(),
  category: z.string().min(2),
  stock: z.coerce.number().int().min(0),
  imageUrl: z.string().refine((value) => value === "" || z.url().safeParse(value).success || /^data:image\/(png|jpeg|webp);base64,/.test(value), "Imagem inválida.").optional(),
});

router.get("/", async (_req, res) => {
  const products = await prisma.product.findMany({
    orderBy: { createdAt: "desc" },
  });

  res.json(products);
});


router.get("/:id", async (req, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      return res.status(404).json({ message: "Produto não encontrado." });
    }

    return res.json(product);
  } catch (error) {
    return next(error);
  }
});


router.post("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = productSchema.parse(req.body);
    const categoryName = data.category.trim();
    await prisma.category.upsert({
      where: { name: categoryName },
      update: {},
      create: { name: categoryName },
    });

    const product = await prisma.product.create({
      data: {
        name: data.name,
        description: data.description,
        price: data.price,
        category: categoryName,
        stock: data.stock,
        imageUrl: data.imageUrl || null,
      },
    });

    return res.status(201).json(product);
  } catch (error) {
    next(error);
  }
});


router.put("/:id", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const data = productSchema.parse(req.body);
    const categoryName = data.category.trim();

    await prisma.category.upsert({
      where: { name: categoryName },
      update: {},
      create: { name: categoryName },
    });

    const previous = await prisma.product.findUnique({ where: { id }, select: { id: true, price: true } });
    if (!previous) return res.status(404).json({ message: "Produto não encontrado." });
    const product = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.product.update({
        where: { id },
        data: {
          name: data.name,
          description: data.description,
          price: data.price,
          category: categoryName,
          stock: data.stock,
          imageUrl: data.imageUrl || null,
        },
      });
      await enqueuePriceChangeNotifications(transaction, {
        id,
        name: updated.name,
        oldPrice: Number(previous.price),
        newPrice: Number(updated.price),
      });
      return updated;
    });

    return res.json(product);
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    await prisma.product.delete({
      where: { id },
    });

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});


export default router;
