import mongoose from "mongoose";

const playCountSchema = new mongoose.Schema({
  // For songs: songId, for albums: album name, for artists/listeners: userId
  itemId: { type: String, required: true, index: true },
  category: { 
    type: String, 
    required: true, 
    enum: ['songs', 'albums', 'artists', 'listeners'],
    index: true 
  },
  // Range: 'all-time' or date string like '2024-01-15' for daily
  range: { type: String, required: true, default: 'all-time', index: true },
  count: { type: Number, required: true, default: 0 },
  lastPlayed: { type: Date, default: Date.now }
}, { timestamps: true });

// Compound index for efficient queries
playCountSchema.index({ category: 1, range: 1, count: -1 });
playCountSchema.index({ category: 1, range: 1, itemId: 1 }, { unique: true });

const playCountModel = mongoose.models.playcount || mongoose.model("playcount", playCountSchema);

export default playCountModel;


