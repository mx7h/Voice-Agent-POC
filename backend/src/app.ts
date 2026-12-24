import express from "express";
import cors from "cors";
import { errorMiddleware } from "./middleware/error.middleware.js";
import healthRoutes from "./routes/health.routes.js";
import routes from "./routes/index.js";

const app = express();

// Render puts one proxy in front of the app; needed for the real visitor address.
app.set("trust proxy", 1);

// Middlewares
const clientUrl = process.env.CLIENT_URL || "http://localhost:8080";

app.use(
  cors({
    origin: clientUrl,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api/v1/health", healthRoutes);
app.use("/api/v1", routes);

app.use(errorMiddleware);

export default app;
