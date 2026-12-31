import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { calculateShipping, findDeliveryExclusion } from "../utils/shipping.js";
import { getRouteId } from "../utils/route-param.js";

const router = Router();
const addressSchema = z.object({
  label: z.string().min(2),
  recipientName: z.string().min(2),
  street: z.string().min(3),
  number: z.string().min(1),
  complement: z.string().optional(),
  neighborhood: z.string().min(2),
  city: z.string().trim().refine((city) => city.toLocaleLowerCase("pt-BR") === "rio de janeiro", {
    message: "Atendemos somente endereços na cidade do Rio de Janeiro.",
  }).transform(() => "Rio de Janeiro"),
  state: z.literal("RJ"),
  postalCode: z.string().min(5),
  recipientMessage: z.string().trim().max(500).optional(),
  anonymousGift: z.boolean().optional(),
});

router.post("/validate-cep", async (req, res, next) => {
  try {
    const postalCode = z.string().regex(/^\d{5}-?\d{3}$/).parse(req.body.postalCode);
    const cleanedPostalCode = postalCode.replace(/\D/g, "");
    const response = await fetch(`https://viacep.com.br/ws/${cleanedPostalCode}/json/`);
    if (!response.ok) throw new Error("Não foi possível validar o CEP.");

    const result = await response.json() as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (result.erro) {
      return res.status(422).json({ message: "CEP não encontrado. Confira o número informado." });
    }
    if (result.localidade?.trim().toLocaleLowerCase("pt-BR") !== "rio de janeiro" || result.uf !== "RJ") {
      return res.status(422).json({ message: "Atendemos somente CEPs da cidade do Rio de Janeiro." });
    }

    return res.json({
      valid: true,
      postalCode: cleanedPostalCode.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
      street: result.logradouro ?? "",
      neighborhood: result.bairro ?? "",
      city: result.localidade ?? "",
      state: result.uf ?? "",
    });
  } catch (error) {
    return next(error);
  }
});

router.use(requireAuth);

router.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
    });
    const addressesWithDeliveryRates = await Promise.all(addresses.map(async (address) => {
      const exclusion = await findDeliveryExclusion(address.neighborhood, address.street);
      const deliveryRate = exclusion ? null : await calculateShipping(address.neighborhood, address.street);
      return {
        ...address,
        deliveryRate,
        deliveryUnavailable: exclusion
          ? `Não realizamos entregas para ${exclusion.location}.`
          : deliveryRate ? null : "Ainda não há taxa cadastrada para este bairro ou rua.",
      };
    }));
    return res.json(addressesWithDeliveryRates);
  } catch (error) { next(error); }
});

router.post("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = addressSchema.parse(req.body);
    const exclusion = await findDeliveryExclusion(data.neighborhood, data.street);
    if (exclusion) {
      return res.status(422).json({ message: `Não realizamos entregas para ${exclusion.location}. Escolha a retirada na loja ou fale com a equipe.` });
    }
    const shipping = await calculateShipping(data.neighborhood, data.street);
    if (!shipping) {
      return res.status(422).json({ message: "Ainda não há taxa cadastrada para este bairro ou rua. Fale com a loja para confirmar a entrega." });
    }
    const address = await prisma.address.create({
      data: {
        ...data,
        recipientMessage: data.recipientMessage || null,
        anonymousGift: data.anonymousGift ?? false,
        userId: req.user!.id,
      },
    });
    return res.status(201).json({ address, shipping });
  } catch (error) { next(error); }
});


router.delete("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = getRouteId(req, res);
    if (!id) return;

    await prisma.address.deleteMany({
      where: {
        id,
        userId: req.user!.id,
      },
    });

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});


router.post("/quote", async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = z.object({
      street: z.string().min(3),
      neighborhood: z.string().min(2),
      city: z.string().trim().refine((city) => city.toLocaleLowerCase("pt-BR") === "rio de janeiro", {
        message: "Atendemos somente endereços na cidade do Rio de Janeiro.",
      }),
      state: z.literal("RJ"),
      postalCode: z.string().min(5),
    }).parse(req.body);
    const exclusion = await findDeliveryExclusion(data.neighborhood, data.street);
    if (exclusion) {
      return res.status(422).json({ message: `Não realizamos entregas para ${exclusion.location}. Escolha a retirada na loja ou fale com a equipe.` });
    }
    const shipping = await calculateShipping(data.neighborhood, data.street);
    if (!shipping) {
      return res.status(422).json({ message: "Ainda não há taxa cadastrada para este bairro ou rua. Fale com a loja para confirmar a entrega." });
    }
    return res.json(shipping);
  } catch (error) { next(error); }
});

export default router;