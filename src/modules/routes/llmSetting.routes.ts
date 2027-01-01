import { Router } from "express";
import { authMiddleware } from "@/middlewares/auth.middleware";
import {
  deleteLlmSettingHandler,
  getLlmSettingHandler,
  getModelsHandler,
  saveLlmSettingHandler,
} from "@/modules/controllers/llmSetting.controller";

const router = Router();

router.use(authMiddleware);

router.get("/llm", getLlmSettingHandler);
router.post("/llm", saveLlmSettingHandler);
router.delete("/llm", deleteLlmSettingHandler);
router.post("/llm/models", getModelsHandler);

export default router;
