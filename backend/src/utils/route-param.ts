import type { Request, Response } from "express";

export function getRouteId(req: Request, res: Response): string | null {
  const id = req.params.id;

  if (typeof id !== "string" || id.trim().length === 0) {
    res.status(400).json({ message: "Identificador inválido." });
    return null;
  }

  return id;
}
