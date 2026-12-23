import mongoose from "mongoose";

export const INTERVIEW_TYPES = [
  "Technical",
  "HR",
  "Managerial",
  "Online Assessment",
];

export const INTERVIEW_STATUSES = [
  "Scheduled",
  "Completed",
  "Cancelled",
  "Rescheduled",
];

const interviewSchema = new mongoose.Schema(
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
      required: [true, "Application reference is required"],
    },
    title: {
      type: String,
      trim: true,
      maxlength: 140,
      default: "",
    },
    interviewDateTime: {
      type: Date,
      required: [true, "Interview date and time are required"],
    },
    interviewType: {
      type: String,
      enum: INTERVIEW_TYPES,
      default: "Technical",
    },
    locationOrLink: { type: String, trim: true, maxlength: 400, default: "" },
    prepNotes: { type: String, trim: true, maxlength: 5000, default: "" },
    status: {
      type: String,
      enum: INTERVIEW_STATUSES,
      default: "Scheduled",
    },
    feedback: { type: String, trim: true, maxlength: 5000, default: "" },
  },
  { timestamps: true }
);

interviewSchema.index({ userId: 1, interviewDateTime: 1 });
interviewSchema.index({ userId: 1, applicationId: 1 });

export default mongoose.model("Interview", interviewSchema);
