import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { normalizeNeighborhood } from "../utils/shipping.js";
import { getRouteId } from "../utils/route-param.js";

const router = Router();
const deliveryRateSchema = z.object({
  neighborhood: z.string().trim().min(2, "Informe um bairro com pelo menos 2 caracteres."),
  fee: z.coerce.number().finite().min(0, "A taxa não pode ser negativa."),
});

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

router.use(requireAuth, requireAdmin);

router.get("/rates", async (_req, res, next) => {
  try {
    const rates = await prisma.deliveryRate.findMany({ orderBy: { neighborhood: "asc" } });
    return res.json(rates);
  } catch (error) {
    return next(error);
  }
});

router.post("/rates", async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = deliveryRateSchema.parse(req.body);
    const rate = await prisma.deliveryRate.create({
      data: {
        neighborhood: data.neighborhood,
        normalizedNeighborhood: normalizeNeighborhood(data.neighborhood),
        fee: data.fee,
      },
    });
    return res.status(201).json(rate);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ message: "Já existe uma taxa cadastrada para este bairro." });
    }
    return next(error);
  }
});


router.put("/rates/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    const data = deliveryRateSchema.parse(req.body);

    const rate = await prisma.deliveryRate.update({
      where: { id },
      data: {
        neighborhood: data.neighborhood,
        normalizedNeighborhood: normalizeNeighborhood(data.neighborhood),
        fee: data.fee,
      },
    });

    return res.json(rate);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({
        message: "Já existe uma taxa cadastrada para este bairro.",
      });
    }

    return next(error);
  }
});


router.delete("/rates/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    await prisma.deliveryRate.delete({
      where: { id },
    });

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});


export default router;
