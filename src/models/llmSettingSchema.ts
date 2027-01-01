import mongoose, { Schema } from "mongoose";
import { LLM_PROVIDERS } from "@/modules/llm/providers";

// Kept out of the user schema, because users are cached in Redis and sent to the client
const llmSettingSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    provider: {
      type: String,
      enum: LLM_PROVIDERS,
      required: true,
    },
    model: {
      type: String,
      required: true,
      trim: true,
    },
    // empty means: use the same model for complex tasks
    complexModel: {
      type: String,
      default: "",
      trim: true,
    },
    encryptedKey: {
      type: String,
      required: true,
    },
    keyHint: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

export const LlmSetting =
  mongoose.models.LlmSetting || mongoose.model("LlmSetting", llmSettingSchema);
export default LlmSetting;
