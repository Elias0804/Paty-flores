import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { getRouteId } from "../utils/route-param.js";

const router = Router();

router.get("/", async (_req, res, next) => {
	try {
		const categories = await prisma.category.findMany({
			orderBy: { name: "asc" },
		});

		if (categories.length === 0) {
			const productCategories = await prisma.product.findMany({
				distinct: ["category"],
				select: { category: true },
				orderBy: { category: "asc" },
			}) as Array<{ category: string }>;
			return res.json(productCategories.map((product, index) => ({
				id: `existing-${index}`,
				name: product.category,
			})));
		}

		return res.json(categories);
	} catch (error) {
		return next(error);
	}
});

const categorySchema = z.object({
	name: z.string().trim().min(2, "Informe um nome com pelo menos 2 caracteres."),
});

const categoryImageSchema = z.object({
	name: z.string().trim().min(2, "Informe o nome da categoria."),
	imageUrl: z.string().trim().max(8_000_000).nullable().refine(
		(value) => value === null || value === "" || value.startsWith("/") && !value.startsWith("//")
			|| z.url().safeParse(value).success
			|| /^data:image\/(png|jpeg|webp);base64,/.test(value),
		"Informe uma URL ou imagem válida.",
	),
});

router.patch("/image", requireAuth, requireAdmin, async (req, res, next) => {
	try {
		const data = categoryImageSchema.parse(req.body);
		const category = await prisma.category.upsert({
			where: { name: data.name },
			update: { imageUrl: data.imageUrl || null },
			create: { name: data.name, imageUrl: data.imageUrl || null },
		});
		return res.json(category);
	} catch (error) {
		return next(error);
	}
});

router.post("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
	try {
		const data = categorySchema.parse(req.body);
		const category = await prisma.category.create({
			data: { name: data.name },
		});
		return res.status(201).json(category);
	} catch (error) {
		return next(error);
	}
});


router.put("/:id", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const data = categorySchema.parse(req.body);

    const current = await prisma.category.findUnique({
      where: { id },
    });

    if (!current) {
      return res.status(404).json({ message: "Categoria não encontrada." });
    }

    await prisma.$transaction([
      prisma.category.update({
        where: { id },
        data: { name: data.name },
      }),
      prisma.product.updateMany({
        where: { category: current.name },
        data: { category: data.name },
      }),
    ]);

    return res.json({ id, name: data.name, imageUrl: current.imageUrl });
  } catch (error) {
    return next(error);
  }
});



router.delete("/:id", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const category = await prisma.category.findUnique({
      where: { id },
    });

    if (!category) {
      return res.status(404).json({ message: "Categoria não encontrada." });
    }

    const productCount = await prisma.product.count({
      where: { category: category.name },
    });

    if (productCount > 0) {
      return res.status(409).json({
        message: `Não é possível excluir: existem ${productCount} produto(s) nesta categoria.`,
      });
    }

    await prisma.category.delete({ where: { id } });

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});


export default router;
