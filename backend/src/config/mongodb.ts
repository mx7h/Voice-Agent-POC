import mongoose from "mongoose";

export const connectDB = async () => {
  // Already connected, or connecting (e.g. agent prewarm is still running
  // when the job entry point starts).
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (mongoose.connection.readyState === 2) {
    await mongoose.connection.asPromise();
    return;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI!);

    console.log("✅ MongoDB Connected");
  } catch (error) {
    console.error("❌ MongoDB Connection Failed", error);

    process.exit(1);
  }
};
