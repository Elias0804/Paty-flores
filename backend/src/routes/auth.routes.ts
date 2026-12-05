import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { signToken } from "../lib/jwt.js";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.email(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

router.post("/register", async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);

    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      return res.status(409).json({ message: "Este e-mail já está cadastrado." });
    }

    const password = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        password,
        role: "CUSTOMER",
      },
    });

    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    const isValidPassword = await bcrypt.compare(data.password, user.password);

    if (!isValidPassword) {
      return res.status(401).json({ message: "Credenciais inválidas." });
    }

    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    next(error);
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
      },
    });

    if (!user) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

const profileSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().trim().toLowerCase(),
  paymentMethods: z.array(z.enum(["PIX", "CARD", "BOLETO"])).max(3).optional(),
});

router.put("/me", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const existingUser = await prisma.user.findFirst({
      where: { email: data.email, NOT: { id: req.user!.id } },
      select: { id: true },
    });
    if (existingUser) {
      return res.status(409).json({ message: "Este e-mail já está sendo usado por outra conta." });
    }

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        name: data.name,
        email: data.email,
        ...(data.paymentMethods ? { paymentMethods: data.paymentMethods } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        paymentMethods: true,
      },
    });

    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

export default router;
