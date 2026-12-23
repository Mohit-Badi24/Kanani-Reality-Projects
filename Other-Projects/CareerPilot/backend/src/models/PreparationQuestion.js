import mongoose from "mongoose";

const preparationQuestionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      maxlength: 60,
    },
    question: {
      type: String,
      required: [true, "Question or topic is required"],
      trim: true,
      maxlength: 500,
    },
    answerNotes: { type: String, trim: true, maxlength: 8000, default: "" },
    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      default: "Medium",
    },
    tags: { type: [String], default: [] },
    resourceUrl: { type: String, trim: true, maxlength: 400, default: "" },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

preparationQuestionSchema.index({ userId: 1, category: 1, isCompleted: 1 });

export default mongoose.model("PreparationQuestion", preparationQuestionSchema);
