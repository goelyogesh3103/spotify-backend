import mongoose from "mongoose";

const playlistSchema = new mongoose.Schema({
  name: { type: String, required: true },
  desc: { type: String, required: true },
  bgColour: { type: String, required: true, default: '#1DB954' },
  image: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true }, // Owner
  collaborators: [{ 
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'user' },
    role: { type: String, enum: ['editor', 'viewer'], default: 'editor' },
    addedAt: { type: Date, default: Date.now }
  }],
  songs: [{ 
    songId: { type: mongoose.Schema.Types.ObjectId, ref: 'song' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'user' },
    addedAt: { type: Date, default: Date.now },
    order: { type: Number, default: 0 }
  }],
  isPublic: { type: Boolean, default: false },
  lastEditedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'user' },
  lastEditedAt: { type: Date, default: Date.now }
}, { timestamps: true });

// Indexes for efficient queries
playlistSchema.index({ userId: 1 });
playlistSchema.index({ 'collaborators.userId': 1 });
playlistSchema.index({ isPublic: 1 });

const playlistModel = mongoose.models.playlist || mongoose.model("playlist", playlistSchema);

export default playlistModel;


