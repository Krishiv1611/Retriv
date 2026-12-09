import mongoose from "mongoose";

let isConnected = false;

export async function dbConnection() {
  if (isConnected) {
    console.log("Using existing MongoDB connection.");
    return;
  }

  try {
    const mongoUrl = process.env.MONGODB_URL || process.env.DB_URL;
    if (!mongoUrl) {
      throw new Error("MONGODB_URL is not defined in environment variables.");
    }
    console.log("Connecting to MongoDB...");
    await mongoose.connect(mongoUrl);

    isConnected = true;
    console.log("MongoDB connected.");
  } catch (error) {
    console.error("MongoDB connection error:", error);
    process.exit(1);
  }
}