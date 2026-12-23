import { Counter } from '../models/Counter.js';

export async function generateBugId() {
  const counter = await Counter.findByIdAndUpdate(
    'bugId',
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // Start sequence at 1001 on first counter insert
  if (counter.seq < 1001) {
    const initialized = await Counter.findByIdAndUpdate(
      'bugId',
      { $set: { seq: 1001 } },
      { new: true }
    );
    return `BUG-${initialized.seq}`;
  }

  return `BUG-${counter.seq}`;
}
