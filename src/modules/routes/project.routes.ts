import { Router, Request, Response, NextFunction } from "express";
import { isValidObjectId } from "mongoose";
import { authMiddleware } from "@/middlewares/auth.middleware";
import {
  createProject,
  deleteProject,
  getProjectById,
  getProjectsByUser,
  updateProject,
} from "@/modules/controllers/project.controller";

const router = Router();

router.use(authMiddleware);

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const { title } = req.body ?? {};
    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "Title must be a non-empty string" });
    }

    const project = await createProject({ title: title.trim(), userId });
    return res.status(201).json(project);
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const projects = await getProjectsByUser(userId);
    return res.status(200).json(projects);
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:projectId",
  async (
    req: Request<{ projectId: string }>,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const userId = req.user?._id;
      if (!userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const { projectId } = req.params;
      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ message: "Invalid projectId" });
      }

      const project = await getProjectById(projectId, userId);
      if (!project) {
        return res.status(404).json({ message: "Project not found" });
      }

      return res.status(200).json(project);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/:projectId",
  async (
    req: Request<{ projectId: string }>,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const userId = req.user?._id;
      if (!userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const { projectId } = req.params;
      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ message: "Invalid projectId" });
      }

      const { title } = req.body ?? {};
      if (typeof title !== "string" || !title.trim()) {
        return res
          .status(400)
          .json({ message: "Title must be a non-empty string" });
      }

      const updatedProject = await updateProject(
        projectId,
        { title: title.trim() },
        userId
      );
      if (!updatedProject) {
        return res.status(404).json({ message: "Project not found" });
      }

      return res.status(200).json(updatedProject);
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:projectId",
  async (
    req: Request<{ projectId: string }>,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const userId = req.user?._id;
      if (!userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const { projectId } = req.params;
      if (!isValidObjectId(projectId)) {
        return res.status(400).json({ message: "Invalid projectId" });
      }

      const deletedProject = await deleteProject(projectId, userId);
      if (!deletedProject) {
        return res.status(404).json({ message: "Project not found" });
      }

      return res.status(200).json({ message: "Project deleted" });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
