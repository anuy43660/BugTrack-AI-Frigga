import mongoose from 'mongoose';

const aiAnalysisSchema = new mongoose.Schema(
  {
    bug: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bug',
      required: true,
      index: true,
    },
    model: {
      type: String,
      required: true,
    },
    analysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    analysisStatus: {
      type: String,
      enum: ['PENDING', 'COMPLETED', 'FAILED'],
      default: 'PENDING',
      index: true,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    warningMessage: {
      type: String,
      default: null,
    },
    includedScreenshots: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

aiAnalysisSchema.index({ bug: 1, createdAt: -1 });

export const AIAnalysis = mongoose.model('AIAnalysis', aiAnalysisSchema);
