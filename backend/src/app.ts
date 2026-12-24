import express from "express";
import cors from "cors";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { loadLogin } from "./middleware/login.middleware.js";
import { requireOwnOrigin } from "./middleware/origin.middleware.js";
import healthRoutes from "./routes/health.routes.js";
import routes from "./routes/index.js";
import { noStore } from "./middleware/cache.middleware.js";
import { getClientUrl } from "./utils/client-url.js";

const app = express();

// Render puts one proxy in front of the app; needed for the real visitor address.
app.set("trust proxy", 1);

// Middlewares
app.use(noStore);
app.use(
  cors({
    origin: getClientUrl(),
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api/v1/health", healthRoutes);
app.use("/api/v1", requireOwnOrigin, loadLogin, routes);

app.use(errorMiddleware);

export default app;
