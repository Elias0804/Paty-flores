import { Router } from "express";
import { requireAdmin, requireAuth } from "../middlewares/auth.middleware.js";
import {
  getWhatsAppCatalogStatus,
  previewWhatsAppCatalog,
  syncWhatsAppCatalog,
} from "../services/whatsapp-catalog.service.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/catalog/status", (_req, res) => {
  return res.json(getWhatsAppCatalogStatus());
});

router.post("/catalog/preview", async (_req, res, next) => {
  try {
    return res.json(await previewWhatsAppCatalog());
  } catch (error) {
    return next(error);
  }
});

router.post("/catalog/sync", async (_req, res, next) => {
  try {
    return res.json(await syncWhatsAppCatalog());
  } catch (error) {
    return next(error);
  }
});

export default router;
