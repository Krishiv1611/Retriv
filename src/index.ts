import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";
import session from "express-session";
import MongoStore from "connect-mongo";
import { dbConnection } from "@/db";
import passport from "@/modules/auth/passport";
import authRouter from "@/modules/routes/auth.routes";
import projectRouter from "@/modules/routes/project.routes";
import docRouter from "@/modules/routes/doc.routes";
import chatRouter from "@/modules/routes/chat.routes";
import llmSettingRouter from "@/modules/routes/llmSetting.routes";
import { redis } from "@/redis";
import { initAgenda } from "@/modules/background-jobs";

const app = express();
const PORT = process.env.PORT || 3000;
const mongoUrl = process.env.MONGODB_URL || process.env.DB_URL;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: process.env.COOKIE_KEY || process.env.SESSION_SECRET || "dev-session-secret",
    resave: false,
    saveUninitialized: false,
    store: mongoUrl ? MongoStore.create({ mongoUrl }) : undefined,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);

app.use(passport.initialize());
app.use(passport.session());

app.use("/auth", authRouter);
app.use("/projects", projectRouter);
app.use("/docs", docRouter);
app.use("/chat", chatRouter);
app.use("/settings", llmSettingRouter);

app.get("/", async (_req: Request, res: Response) => {
  res.json({ message: "server is up" });
});

async function bootstrap() {
  await dbConnection();
  try {
    await initAgenda();
  } catch (error) {
    console.error("Agenda initialization failed:", error);
  }
  // Not awaited: Redis is only a cache, and connect() keeps retrying until it works
  redis.connect().catch((error) => {
    console.error("Redis connection failed, continuing without cache:", error);
  });
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

bootstrap();
