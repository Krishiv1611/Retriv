import { Router, Request, Response, NextFunction } from "express";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import multer from "multer";
import { authMiddleware } from "@/middlewares/auth.middleware";
import {
  createDocHandler,
  createDocumentPdf,
  createDocumentTxtOrMarkdown,
  createDocumentWebLink,
  deleteDocHandler,
  getDocByIdHandler,
  getDocsByProjectHandler,
  updateDocHandler,
} from "@/modules/controllers/doc.controller";
import {
  createStudyGuideHandler,
  createSummaryHandler,
  createVisualGraphHandler,
} from "@/modules/controllers/report.controller";

export const uploadDir = path.join(process.cwd(), "public", "uploads");

if (!existsSync(uploadDir)) {
  mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([".pdf", ".txt", ".md"]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const safeName = path.basename(file.originalname);
    cb(null, `${uniqueSuffix}-${safeName}`);
  },
});

const documentFileFilter: multer.Options["fileFilter"] = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_EXTENSIONS.has(ext)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        "Invalid file type. Only .pdf, .txt, and .md documents are allowed."
      )
    );
  }
};

const upload = multer({
  storage,
  fileFilter: documentFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

const router = Router();

router.use(authMiddleware);

router.post("/pdf", upload.single("file"), createDocumentPdf);
router.post(
  "/txt-or-markdown",
  upload.single("file"),
  createDocumentTxtOrMarkdown
);
router.post("/web-link", createDocumentWebLink);

router.post("/", createDocHandler);
router.get("/project/:projectId", getDocsByProjectHandler);
router.get("/:docId", getDocByIdHandler);
router.patch("/:docId", updateDocHandler);
router.delete("/:docId", deleteDocHandler);

router.post("/:docId/summary", createSummaryHandler);
router.post("/:docId/study-guide", createStudyGuideHandler);
router.post("/:docId/visual-graph", createVisualGraphHandler);

router.use(
  (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ message: err.message });
    }
    if (
      err instanceof Error &&
      err.message.startsWith("Invalid file type.")
    ) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
);

export default router;
