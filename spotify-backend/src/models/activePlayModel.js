import mongoose from "mongoose";

const activePlaySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true, index: true },
  userName: { type: String, required: true },
  songId: { type: mongoose.Schema.Types.ObjectId, ref: 'song', required: true },
  songName: { type: String, required: true },
  startedAt: { type: Date, default: Date.now, index: true },
  lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

// TTL index to auto-delete old entries (after 5 minutes of inactivity)
activePlaySchema.index({ lastUpdated: 1 }, { expireAfterSeconds: 300 });

const activePlayModel = mongoose.models.activeplay || mongoose.model("activeplay", activePlaySchema);

export default activePlayModel;


