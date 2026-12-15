import mongoose, { Schema } from "mongoose";

const docSchema = new Schema(
  {
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      default: "",
    },
    studyGuide: {
      type: String,
      default: "",
    },
    visualGraph: {
      type: String,
      default: "",
    },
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
  },
  { timestamps: true }
);

docSchema.index({ projectId: 1, userId: 1 });

export const Document =
  mongoose.models.Document || mongoose.model("Document", docSchema);
export default Document;
