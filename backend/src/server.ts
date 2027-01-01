
import bcrypt from "bcryptjs";
import app from "./app.js";
import { prisma } from "./lib/prisma.js";
import { startNotificationWorker } from "./services/notification.service.js";

async function ensureDefaultAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  // A criação do administrador é opcional.
  // Sem as duas variáveis, nenhum administrador será criado automaticamente.
  if (!adminEmail && !adminPassword) {
    console.log("Admin creation skipped: credentials not configured.");
    return;
  }

  if (!adminEmail || !adminPassword) {
    throw new Error(
      "Configure ADMIN_EMAIL and ADMIN_PASSWORD together."
    );
  }

  if (adminPassword.length < 12) {
    throw new Error(
      "ADMIN_PASSWORD must contain at least 12 characters."
    );
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (existingAdmin) {
    if (existingAdmin.role !== "ADMIN") {
      console.warn(
        "The configured admin email already belongs to a non-admin user. No permissions were changed."
      );
    } else if (!(await bcrypt.compare(adminPassword, existingAdmin.password))) {
      await prisma.user.update({
        where: { id: existingAdmin.id },
        data: { password: await bcrypt.hash(adminPassword, 12) },
      });
      console.log("Configured administrator password synchronized.");
    } else {
      console.log("Configured administrator already exists.");
    }

    return;
  }

  const hashedPassword = await bcrypt.hash(adminPassword, 12);

  await prisma.user.create({
    data: {
      name: "Administrador",
      email: adminEmail,
      password: hashedPassword,
      role: "ADMIN",
    },
  });

  console.log("Configured administrator created successfully.");
}


async function startServer() {
  const port = Number(process.env.PORT ?? 4000);

  console.log("[STARTUP] Starting Paty Flores API...");
  console.log("[STARTUP] Checking database connection...");

  await prisma.$connect();
  console.log("[STARTUP] Database connection established.");

  console.log("[STARTUP] Checking default administrator...");

  await ensureDefaultAdmin();

  console.log("[STARTUP] Administrator verification completed.");

  console.log("[STARTUP] Starting notification worker...");
  startNotificationWorker();

  console.log("[STARTUP] Preparing HTTP server...");

  app.listen(port, "0.0.0.0", () => {
    console.log(`[STARTUP] Paty Flores API running on port ${port}.`);
  });
}


startServer().catch((error: unknown) => {
  console.error("Failed to start Paty Flores API:", error);
  process.exitCode = 1;
});
