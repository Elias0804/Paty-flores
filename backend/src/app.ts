
import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes.js";
import productRoutes from "./routes/product.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import orderRoutes from "./routes/order.routes.js";
import addressRoutes from "./routes/address.routes.js";
import customerRoutes from "./routes/customer.routes.js";
import shippingRoutes from "./routes/shipping.routes.js";
import storefrontRoutes from "./routes/storefront.routes.js";
import whatsappRoutes from "./routes/whatsapp.routes.js";
import notificationsRoutes from "./routes/notifications.routes.js";
import errorMiddleware from "./middlewares/error.middleware.js";

const app = express();

const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  process.env.FRONTEND_URL,
].filter((origin): origin is string => Boolean(origin));

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "8mb" }));

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: "paty-flores-backend",
    message: "API da loja Paty Flores. Use /health ou /api/*",
  });
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "paty-flores-backend" });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/shipping", shippingRoutes);
app.use("/api/storefront", storefrontRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/notifications", notificationsRoutes);

app.use(errorMiddleware);

export default app;
