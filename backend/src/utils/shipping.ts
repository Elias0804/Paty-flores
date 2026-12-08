import { prisma } from "../lib/prisma.js";

export function normalizeLocation(location: string) {
  return location
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export async function findDeliveryExclusion(neighborhood: string, street: string) {
  const exclusions = await prisma.deliveryExclusion.findMany({
    where: {
      OR: [
        { matchType: "STREET", normalizedLocation: normalizeLocation(street) },
        { matchType: "NEIGHBORHOOD", normalizedLocation: normalizeLocation(neighborhood) },
      ],
    },
    orderBy: { matchType: "asc" },
  });
  return exclusions.find((exclusion) => exclusion.matchType === "STREET")
    ?? exclusions.find((exclusion) => exclusion.matchType === "NEIGHBORHOOD")
    ?? null;
}

export async function calculateShipping(neighborhood: string, street: string) {
  const streetRate = await prisma.deliveryRate.findUnique({
    where: {
      matchType_normalizedLocation: {
        matchType: "STREET",
        normalizedLocation: normalizeLocation(street),
      },
    },
  });
  const rate = streetRate ?? await prisma.deliveryRate.findUnique({
    where: {
      matchType_normalizedLocation: {
        matchType: "NEIGHBORHOOD",
        normalizedLocation: normalizeLocation(neighborhood),
      },
    },
  });

  if (!rate) return null;

  return {
    fee: Number(rate.fee),
    method: rate.matchType === "STREET" ? "street" as const : "neighborhood" as const,
    location: rate.location,
  };
}