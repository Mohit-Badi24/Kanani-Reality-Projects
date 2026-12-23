import mongoose from "mongoose";

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"];

const taskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      default: null,
    },
    title: {
      type: String,
      required: [true, "Task title is required"],
      trim: true,
      maxlength: 160,
    },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: "Medium",
    },
    dueDate: { type: Date, default: null },
    category: { type: String, trim: true, maxlength: 60, default: "General" },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

taskSchema.index({ userId: 1, isCompleted: 1, dueDate: 1 });

export default mongoose.model("Task", taskSchema);
