import { Request, Response, NextFunction } from "express";
import { findByAccessToken } from "@/modules/controllers/user.controller";

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.isAuthenticated?.()) {
      return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await findByAccessToken(token);

    if (!user) {
      return res.status(401).json({ message: "Invalid token" });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}