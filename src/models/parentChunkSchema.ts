import mongoose, { Schema } from "mongoose";

const parentChunkSchema = new Schema(
  {
    chunkId: {
      type: String,
      required: true,
      unique: true,
    },
    content: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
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
    docId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

parentChunkSchema.index({ projectId: 1, userId: 1 });
parentChunkSchema.index({ docId: 1, userId: 1 });

export const ParentChunk =
  mongoose.models.ParentChunk ||
  mongoose.model("ParentChunk", parentChunkSchema);
export default ParentChunk;
