import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth } from "../middlewares/auth.middleware.js";
import { getNotificationConfiguration } from "../services/notification.service.js";
import { getRouteId } from "../utils/route-param.js";

const router = Router();

router.get("/status", requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const [pending, failed, latestFailures] = await Promise.all([
      prisma.notificationOutbox.count({ where: { status: { in: ["PENDING", "PROCESSING"] } } }),
      prisma.notificationOutbox.count({ where: { status: "FAILED" } }),
      prisma.notificationOutbox.findMany({
        where: { status: "FAILED" },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, channel: true, template: true, lastError: true, createdAt: true },
      }),
    ]);
    return res.json({ configuration: getNotificationConfiguration(), pending, failed, latestFailures });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/retry", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;
    const result = await prisma.notificationOutbox.updateMany({
      where: { id, status: "FAILED" },
      data: { status: "PENDING", attempts: 0, availableAt: new Date(), lockedAt: null, lastError: null },
    });
    if (result.count === 0) return res.status(409).json({ message: "A notificação não está em estado de falha para reenvio." });
    return res.json({ message: "Notificação adicionada novamente à fila." });
  } catch (error) {
    return next(error);
  }
});

export default router;
