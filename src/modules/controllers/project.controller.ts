import type { Types } from "mongoose";
import Project from "@/models/projectSchema";

export interface CreateProjectInput {
  title: string;
  userId: string | Types.ObjectId;
}

export interface UpdateProjectInput {
  title?: string;
}

export async function createProject({ title, userId }: CreateProjectInput) {
  return Project.create({ title, userId });
}

export async function getProjectsByUser(userId: string | Types.ObjectId) {
  return Project.find({ userId }).sort({ createdAt: -1 });
}

export async function getProjectById(
  projectId: string | Types.ObjectId,
  userId?: string | Types.ObjectId
) {
  const filter = userId ? { _id: projectId, userId } : { _id: projectId };
  return Project.findOne(filter);
}

export async function updateProject(
  projectId: string | Types.ObjectId,
  data: UpdateProjectInput,
  userId?: string | Types.ObjectId
) {
  const updates: UpdateProjectInput = {};
  if (data.title !== undefined) updates.title = data.title;

  const filter = userId ? { _id: projectId, userId } : { _id: projectId };
  return Project.findOneAndUpdate(filter, updates, {
    new: true,
    runValidators: true,
  });
}

export async function deleteProject(
  projectId: string | Types.ObjectId,
  userId?: string | Types.ObjectId
) {
  const filter = userId ? { _id: projectId, userId } : { _id: projectId };
  return Project.findOneAndDelete(filter);
}
