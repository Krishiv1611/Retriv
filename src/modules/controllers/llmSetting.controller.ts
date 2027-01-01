import type { NextFunction, Request, Response } from "express";
import type { Types } from "mongoose";
import LlmSetting from "@/models/llmSettingSchema";
import { getLlmErrorMessage, LlmUserError } from "@/modules/llm/llmError";
import {
  DEFAULT_MODELS,
  isLlmProvider,
  listModels,
  type LlmProvider,
  testModel,
} from "@/modules/llm/providers";
import { decryptText, encryptText } from "@/utils/encryption";

export async function getLlmSetting(userId: string | Types.ObjectId) {
  return LlmSetting.findOne({ userId });
}

// The key itself never leaves the server, only its last 4 characters.
function toSafeSetting(setting: {
  provider: LlmProvider;
  model: string;
  complexModel?: string;
  keyHint: string;
}) {
  const { provider, model, complexModel = "", keyHint } = setting;
  return { provider, model, complexModel, keyHint };
}

// Uses the key from the request, or the saved one when the user only changes the model.
async function resolveApiKey(
  userId: string,
  provider: LlmProvider,
  apiKey: unknown
): Promise<string> {
  if (typeof apiKey === "string" && apiKey.trim()) return apiKey.trim();

  const saved = await getLlmSetting(userId);
  if (!saved || saved.provider !== provider) {
    throw new LlmUserError("Enter your API key.");
  }
  try {
    return decryptText(saved.encryptedKey, userId);
  } catch {
    throw new LlmUserError("Your saved API key can't be read. Enter it again.");
  }
}

export async function getLlmSettingHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const setting = await getLlmSetting(userId);
    return res
      .status(200)
      .json({ setting: setting ? toSafeSetting(setting) : null });
  } catch (error) {
    next(error);
  }
}

export async function getModelsHandler(req: Request, res: Response) {
  const userId = req.user?._id?.toString();
  if (!userId) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const { provider, apiKey } = req.body ?? {};
  if (!isLlmProvider(provider)) {
    return res.status(400).json({ message: "Choose a provider." });
  }

  try {
    const models = await listModels(
      provider,
      await resolveApiKey(userId, provider, apiKey)
    );
    const defaultModel = DEFAULT_MODELS[provider];

    return res.status(200).json({
      models,
      defaultModel: models.includes(defaultModel) ? defaultModel : "",
    });
  } catch (error) {
    return res.status(400).json({ message: getLlmErrorMessage(error) });
  }
}

export async function saveLlmSettingHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const userId = req.user?._id?.toString();
  if (!userId) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  const { provider, model, complexModel = "", apiKey } = req.body ?? {};
  if (!isLlmProvider(provider)) {
    return res.status(400).json({ message: "Choose a provider." });
  }
  if (typeof model !== "string" || !model.trim()) {
    return res.status(400).json({ message: "Choose a model." });
  }
  if (typeof complexModel !== "string") {
    return res.status(400).json({ message: "Choose a model for complex tasks." });
  }

  // both models answer questions, so both must be able to search
  const models = [...new Set([model.trim(), complexModel.trim()])].filter(Boolean);

  let key: string;
  try {
    key = await resolveApiKey(userId, provider, apiKey);

    for (const name of models) {
      if (!(await testModel({ provider, model: name, apiKey: key }))) {
        return res.status(400).json({
          message: `${name} can't use tools, so it can't search your documents. Choose another one.`,
        });
      }
    }
  } catch (error) {
    return res.status(400).json({ message: getLlmErrorMessage(error) });
  }

  try {
    const setting = await LlmSetting.findOneAndUpdate(
      { userId },
      {
        provider,
        model: model.trim(),
        complexModel: complexModel.trim(),
        encryptedKey: encryptText(key, userId),
        keyHint: key.slice(-4),
      },
      { new: true, upsert: true, runValidators: true }
    );
    return res.status(200).json({ setting: toSafeSetting(setting) });
  } catch (error) {
    next(error);
  }
}

export async function deleteLlmSettingHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    await LlmSetting.deleteOne({ userId });
    return res.status(200).json({ message: "API key removed" });
  } catch (error) {
    next(error);
  }
}
