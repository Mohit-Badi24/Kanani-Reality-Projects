import mongoose from "mongoose";

export const PROFICIENCY_LEVELS = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Expert",
];

const resourceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { _id: false }
);

const skillSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Skill name is required"],
      trim: true,
      maxlength: 80,
    },
    category: {
      type: String,
      required: [true, "Skill category is required"],
      trim: true,
      maxlength: 60,
    },
    proficiencyLevel: {
      type: String,
      enum: PROFICIENCY_LEVELS,
      default: "Beginner",
    },
    progressPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    learningResources: { type: [resourceSchema], default: [] },
    targetDate: { type: Date, default: null },
    isCompleted: { type: Boolean, default: false },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
  },
  { timestamps: true }
);

skillSchema.index({ userId: 1, category: 1 });

export default mongoose.model("Skill", skillSchema);
