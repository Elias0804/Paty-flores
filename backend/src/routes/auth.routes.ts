import { Router } from "express";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { signToken } from "../lib/jwt.js";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";

const router = Router();
const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
const authenticationLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Muitas tentativas. Aguarde alguns minutos e tente novamente." },
});
const verificationLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Muitas solicitações de código. Aguarde alguns minutos e tente novamente." },
});

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

const normalizePhone = (value: string) => {
  const digits = value.replace(/\D/g, "");
  const international = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return /^\d{12,15}$/.test(international) ? international : null;
};

const phoneSchema = z.string().trim().max(25).optional()
  .transform((value) => value === undefined ? undefined : value ? normalizePhone(value) : null)
  .refine((value) => value === undefined || value !== null, "Informe um telefone com DDD e código do país.");

const registerSchema = z.object({
  name: z.string().trim().min(2),
  email: emailSchema,
  password: z.string().min(6),
  whatsappNumber: phoneSchema,
  priceAlertsOptIn: z.boolean().default(false),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(6),
});

function hashVerificationCode(userId: string, purpose: "PASSWORD_RESET" | "WHATSAPP_VERIFY", code: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET não configurado no backend.");
  return createHash("sha256").update(`${userId}:${purpose}:${code}:${secret}`).digest("hex");
}

async function createVerificationCode(
  user: { id: string; email: string; whatsappNumber: string | null },
  purpose: "PASSWORD_RESET" | "WHATSAPP_VERIFY",
  channel: "EMAIL" | "WHATSAPP",
) {
  if (channel === "WHATSAPP" && !user.whatsappNumber) return;
  const now = new Date();
  const recentCodes = await prisma.verificationCode.findMany({
    where: { userId: user.id, purpose, createdAt: { gte: new Date(now.getTime() - 15 * 60_000) } },
    select: { createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 4,
  });
  if (recentCodes.length >= 4 || (recentCodes[0] && now.getTime() - recentCodes[0].createdAt.getTime() < 60_000)) return;

  const code = String(randomInt(100000, 1_000_000));
  const recipient = channel === "EMAIL" ? user.email : user.whatsappNumber!;
  const expiresAt = new Date(now.getTime() + 10 * 60_000);
  await prisma.$transaction([
    prisma.verificationCode.create({
      data: {
        userId: user.id,
        recipient,
        purpose,
        channel,
        codeHash: hashVerificationCode(user.id, purpose, code),
        expiresAt,
      },
    }),
    prisma.notificationOutbox.create({
      data: { channel, recipient, template: "verification-code", payload: { code, purpose, expiresAt: expiresAt.toISOString() } },
    }),
  ]);
}

async function verifyCode(
  userId: string,
  purpose: "PASSWORD_RESET" | "WHATSAPP_VERIFY",
  channel: "EMAIL" | "WHATSAPP",
  recipient: string,
  code: string,
) {
  const record = await prisma.verificationCode.findFirst({
    where: { userId, purpose, channel, recipient, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
    orderBy: { createdAt: "desc" },
  });
  if (!record) return null;
  const codeHash = hashVerificationCode(userId, purpose, code);
  const expected = Buffer.from(record.codeHash, "hex");
  const received = Buffer.from(codeHash, "hex");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    await prisma.verificationCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    return null;
  }
  return record;
}

router.post("/register", authenticationLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existingUser = await prisma.user.findFirst({ where: { email: { equals: data.email, mode: "insensitive" } } });
    if (existingUser) return res.status(409).json({ message: "Este e-mail já está cadastrado." });

    const password = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        password,
        whatsappNumber: data.whatsappNumber,
        priceAlertsOptIn: data.priceAlertsOptIn,
        role: "CUSTOMER",
      },
    });
    const token = signToken({ id: user.id, email: user.email, role: user.role });
    return res.status(201).json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, whatsappNumber: user.whatsappNumber },
      token,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ message: "Este e-mail ou WhatsApp já está cadastrado." });
    }
    return next(error);
  }
});

router.post("/login", authenticationLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findFirst({ where: { email: { equals: data.email, mode: "insensitive" } } });
    if (!user || !(await bcrypt.compare(data.password, user.password))) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    const token = signToken({ id: user.id, email: user.email, role: user.role });
    return res.status(200).json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, whatsappNumber: user.whatsappNumber },
      token,
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/forgot-password", verificationLimiter, async (req, res, next) => {
  try {
    const data = z.object({
      email: emailSchema,
      channel: z.enum(["EMAIL", "WHATSAPP"]),
    }).parse(req.body);
    const user = await prisma.user.findFirst({
      where: { email: { equals: data.email, mode: "insensitive" } },
      select: { id: true, email: true, whatsappNumber: true, whatsappVerified: true },
    });
    if (user && (data.channel === "EMAIL" || (user.whatsappVerified && user.whatsappNumber))) {
      await createVerificationCode(user, "PASSWORD_RESET", data.channel);
    }
    return res.json({ message: "Se a conta e o canal forem válidos, enviaremos um código de recuperação." });
  } catch (error) {
    return next(error);
  }
});

router.post("/reset-password", authenticationLimiter, async (req, res, next) => {
  try {
    const data = z.object({
      email: emailSchema,
      channel: z.enum(["EMAIL", "WHATSAPP"]),
      code: z.string().regex(/^\d{6}$/),
      password: z.string().min(6),
    }).parse(req.body);
    const user = await prisma.user.findFirst({
      where: { email: { equals: data.email, mode: "insensitive" } },
      select: { id: true, email: true, whatsappNumber: true, whatsappVerified: true },
    });
    if (!user) return res.status(400).json({ message: "Código inválido ou expirado." });
    if (data.channel === "WHATSAPP" && (!user.whatsappVerified || !user.whatsappNumber)) {
      return res.status(400).json({ message: "Código inválido ou expirado." });
    }
    const recipient = data.channel === "EMAIL" ? user.email : user.whatsappNumber!;
    const verification = await verifyCode(user.id, "PASSWORD_RESET", data.channel, recipient, data.code);
    if (!verification) return res.status(400).json({ message: "Código inválido ou expirado." });

    const password = await bcrypt.hash(data.password, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { password } }),
      prisma.verificationCode.update({ where: { id: verification.id }, data: { usedAt: new Date() } }),
    ]);
    return res.json({ message: "Senha atualizada. Você já pode entrar com a nova senha." });
  } catch (error) {
    return next(error);
  }
});

router.post("/whatsapp/verification/request", requireAuth, verificationLimiter, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, whatsappNumber: true },
    });
    if (!user?.whatsappNumber) {
      return res.status(422).json({ message: "Cadastre um número de WhatsApp no perfil antes de verificar." });
    }
    await createVerificationCode(user, "WHATSAPP_VERIFY", "WHATSAPP");
    return res.json({ message: "Se o número estiver apto, enviaremos um código de verificação pelo WhatsApp." });
  } catch (error) {
    return next(error);
  }
});

router.post("/whatsapp/verification/confirm", requireAuth, authenticationLimiter, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { code } = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { whatsappNumber: true } });
    if (!user?.whatsappNumber) return res.status(422).json({ message: "Cadastre um número de WhatsApp no perfil antes de verificar." });
    const verification = await verifyCode(req.user!.id, "WHATSAPP_VERIFY", "WHATSAPP", user.whatsappNumber, code);
    if (!verification) return res.status(400).json({ message: "Código inválido ou expirado." });
    await prisma.$transaction([
      prisma.user.update({ where: { id: req.user!.id }, data: { whatsappVerified: true } }),
      prisma.verificationCode.update({ where: { id: verification.id }, data: { usedAt: new Date() } }),
    ]);
    return res.json({ message: "Número de WhatsApp verificado." });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        paymentMethods: true,
        whatsappNumber: true,
        whatsappVerified: true,
        priceAlertsOptIn: true,
      },
    });
    if (!user) return res.status(404).json({ message: "Usuário não encontrado." });
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

const profileSchema = z.object({
  name: z.string().trim().min(2),
  email: emailSchema,
  whatsappNumber: phoneSchema,
  priceAlertsOptIn: z.boolean().optional(),
  paymentMethods: z.array(z.enum(["PIX", "CARD"])).max(2).optional(),
});

router.put("/me", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: data.email, mode: "insensitive" }, NOT: { id: req.user!.id } },
      select: { id: true },
    });
    if (existingUser) {
      return res.status(409).json({ message: "Este e-mail já está sendo usado por outra conta." });
    }
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { whatsappNumber: true },
    });
    const phoneChanged = data.whatsappNumber !== undefined && data.whatsappNumber !== currentUser?.whatsappNumber;
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        name: data.name,
        email: data.email,
        ...(data.whatsappNumber !== undefined ? {
          whatsappNumber: data.whatsappNumber,
          ...(phoneChanged ? { whatsappVerified: false } : {}),
        } : {}),
        ...(data.priceAlertsOptIn !== undefined ? { priceAlertsOptIn: data.priceAlertsOptIn } : {}),
        ...(data.paymentMethods ? { paymentMethods: data.paymentMethods } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        paymentMethods: true,
        whatsappNumber: true,
        whatsappVerified: true,
        priceAlertsOptIn: true,
      },
    });
    return res.json({ user });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ message: "Este WhatsApp já está associado a outra conta." });
    }
    return next(error);
  }
});

export default router;
