import mongoose, { Schema } from "mongoose";

const chatSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    thinking: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

chatSchema.index({ projectId: 1, userId: 1, createdAt: 1 });

export const Chat = mongoose.models.Chat || mongoose.model("Chat", chatSchema);
export default Chat;
