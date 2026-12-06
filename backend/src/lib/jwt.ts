
import jwt from "jsonwebtoken";

export type JwtUser = {
  id: string;
  email: string;
  role: "ADMIN" | "CUSTOMER";
};

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "JWT_SECRET must be configured with at least 32 characters."
    );
  }

  return secret;
}

export function signToken(user: JwtUser) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: "7d",
    }
  );
}

export function verifyToken(token: string): JwtUser & { sub: string } {
  return jwt.verify(token, getJwtSecret()) as JwtUser & { sub: string };
}
