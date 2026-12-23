import mongoose from 'mongoose';

export const BUG_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
export const BUG_PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
export const BUG_STATUSES = ['New', 'Assigned', 'In Progress', 'Fixed', 'Closed', 'Reopened'];

const screenshotSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    storageKey: { type: String, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const statusHistorySchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: { type: String, enum: BUG_STATUSES, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, default: '' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bugSchema = new mongoose.Schema(
  {
    bugId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 4,
      maxlength: 180,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    affectedModule: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    reproductionSteps: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    expectedResult: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    actualResult: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    severity: {
      type: String,
      enum: BUG_SEVERITIES,
      default: 'Medium',
      index: true,
    },
    priority: {
      type: String,
      enum: BUG_PRIORITIES,
      default: 'P2',
      index: true,
    },
    status: {
      type: String,
      enum: BUG_STATUSES,
      default: 'New',
      index: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    screenshots: [screenshotSchema],
    browser: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    operatingSystem: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    environment: {
      type: String,
      default: 'Staging',
      trim: true,
      maxlength: 80,
    },
    consoleLogs: {
      type: String,
      default: '',
      maxlength: 12000,
    },
    apiErrorDetails: {
      type: String,
      default: '',
      maxlength: 12000,
    },
    resolutionNotes: {
      type: String,
      default: '',
      maxlength: 4000,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    statusHistory: [statusHistorySchema],
  },
  { timestamps: true }
);

bugSchema.index({ title: 'text', description: 'text', affectedModule: 'text' });
bugSchema.index({ project: 1, status: 1, severity: 1, createdAt: -1 });

export const Bug = mongoose.model('Bug', bugSchema);
