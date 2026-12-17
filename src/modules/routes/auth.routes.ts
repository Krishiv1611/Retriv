import { Router, Request, Response, NextFunction } from "express";
import passport from "@/modules/auth/passport";
import { authMiddleware } from "@/middlewares/auth.middleware";
import { clearAccessToken, updateUser } from "@/modules/controllers/user.controller";

const router = Router();

function sanitizeUser(user: Express.User) {
  const maybeDoc: Express.User & { toObject?: () => Express.User } = user;
  const raw =
    typeof maybeDoc.toObject === "function"
      ? maybeDoc.toObject()
      : { ...user };
  const { googleAccessToken: _at, googleRefreshToken: _rt, ...safeUser } = raw;
  return safeUser;
}

router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    failureRedirect: `${process.env.FRONTEND_URL || "http://localhost:5173"}/login`,
  }),
  (_req: Request, res: Response) => {
    res.redirect(process.env.FRONTEND_URL || "http://localhost:5173");
  }
);

router.get("/me", authMiddleware, (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ message: "Not authenticated" });
  }
  return res.status(200).json(sanitizeUser(req.user));
});

router.patch(
  "/me",
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?._id?.toString();
      if (!userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const { name, image } = req.body ?? {};
      if (name === undefined && image === undefined) {
        return res.status(400).json({ message: "Provide name or image to update" });
      }
      if (name !== undefined && (typeof name !== "string" || !name.trim())) {
        return res.status(400).json({ message: "Name must be a non-empty string" });
      }
      if (image !== undefined && typeof image !== "string") {
        return res.status(400).json({ message: "Image must be a string URL" });
      }

      const updatedUser = await updateUser(userId, {
        name: name?.trim(),
        image: image?.trim(),
      });

      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      return res.status(200).json(sanitizeUser(updatedUser));
    } catch (error) {
      next(error);
    }
  }
);

router.get("/logout", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?._id?.toString();
    if (userId) {
      await clearAccessToken(userId);
    }

    req.logout((err) => {
      if (err) return next(err);
      if (!req.session) {
        res.clearCookie("connect.sid");
        return res.status(200).json({ message: "Logged out" });
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) return next(destroyErr);
        res.clearCookie("connect.sid");
        return res.status(200).json({ message: "Logged out" });
      });
    });
  } catch (error) {
    next(error);
  }
});

export default router;