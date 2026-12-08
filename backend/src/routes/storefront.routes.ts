import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth } from "../middlewares/auth.middleware.js";
import { defaultStorefront, parseStorefrontSettings, storefrontSchema } from "../utils/storefront-settings.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const stored = await prisma.storeSettings.findUnique({ where: { id: "store" } });
    return res.json(stored ? parseStorefrontSettings(stored.content) : defaultStorefront);
  } catch (error) {
    return next(error);
  }
});

router.put("/", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const settings = storefrontSchema.parse(req.body);
    await prisma.storeSettings.upsert({
      where: { id: "store" },
      update: { content: settings },
      create: { id: "store", content: settings },
    });
    return res.json(settings);
  } catch (error) {
    return next(error);
  }
});

export default router;
