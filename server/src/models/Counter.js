import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 1000 },
  status: { type: String },
  ownerId: { type: String },
  acquiredAt: { type: Date },
  expiresAt: { type: Date },
  completedAt: { type: Date },
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

export const Counter = mongoose.model('Counter', counterSchema);
