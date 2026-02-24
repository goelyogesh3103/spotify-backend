import { v2 as cloudinary } from 'cloudinary';
import playlistModel from '../models/playlistModel.js';
import songModel from '../models/songModel.js';
import userModel from '../models/userModel.js';

// Create a new collaborative playlist
export const createPlaylist = async (req, res) => {
  try {
    console.log('Create playlist request received');
    console.log('User:', req.user?._id);
    console.log('Body:', req.body);
    console.log('File:', req.file);

    const { name, desc, bgColour, isPublic } = req.body;
    const imageFile = req.file;

    if (!name || !desc) {
      return res.status(400).json({ success: false, message: "Name and description are required." });
    }

    if (!imageFile) {
      return res.status(400).json({ success: false, message: "Image file is required." });
    }

    if (!req.user || !req.user._id) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    console.log('Uploading image to Cloudinary...');
    const imageUpload = await cloudinary.uploader.upload(imageFile.path, { resource_type: "image" });
    console.log('Image uploaded:', imageUpload.secure_url);

    const playlistData = {
      name: name.trim(),
      desc: desc.trim(),
      bgColour: bgColour?.trim() || '#1DB954',
      image: imageUpload.secure_url,
      userId: req.user._id,
      isPublic: isPublic === true || isPublic === 'true' || isPublic === 'True',
      songs: []
    };

    console.log('Creating playlist with data:', playlistData);
    const playlist = new playlistModel(playlistData);
    await playlist.save();
    console.log('Playlist created successfully:', playlist._id);

    res.status(201).json({ success: true, message: "Playlist created successfully", playlist });

  } catch (error) {
    console.error("Error in createPlaylist controller:", error);
    res.status(500).json({ 
      success: false, 
      message: "Error creating playlist",
      error: error.message 
    });
  }
};

// Get user's playlists (owned and collaborated)
export const getUserPlaylists = async (req, res) => {
  try {
    const userId = req.user._id;
    
    const playlists = await playlistModel.find({
      $or: [
        { userId: userId },
        { 'collaborators.userId': userId }
      ]
    })
    .populate('userId', 'name email')
    .populate('collaborators.userId', 'name email')
    .populate('songs.songId', 'name album image duration')
    .populate('songs.addedBy', 'name')
    .sort({ updatedAt: -1 });

    res.json({ success: true, playlists });

  } catch (error) {
    console.error("Error in getUserPlaylists controller:", error);
    res.status(500).json({ success: false, message: "Error fetching playlists" });
  }
};

// Get public playlists
export const getPublicPlaylists = async (req, res) => {
  try {
    const playlists = await playlistModel.find({ isPublic: true })
      .populate('userId', 'name email')
      .populate('songs.songId', 'name album image duration')
      .sort({ updatedAt: -1 })
      .limit(50);

    res.json({ success: true, playlists });

  } catch (error) {
    console.error("Error in getPublicPlaylists controller:", error);
    res.status(500).json({ success: false, message: "Error fetching public playlists" });
  }
};

// Get single playlist by ID
export const getPlaylist = async (req, res) => {
  try {
    const { id } = req.params;
    
    const playlist = await playlistModel.findById(id)
      .populate('userId', 'name email')
      .populate('collaborators.userId', 'name email')
      .populate('songs.songId', 'name album image duration file lyrics')
      .populate('songs.addedBy', 'name')
      .populate('lastEditedBy', 'name');

    if (!playlist) {
      return res.status(404).json({ success: false, message: "Playlist not found" });
    }

    // Check access
    const userId = req.user?._id?.toString();
    const hasAccess = playlist.isPublic ||
      playlist.userId._id.toString() === userId ||
      playlist.collaborators.some(c => c.userId._id.toString() === userId);

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    res.json({ success: true, playlist });

  } catch (error) {
    console.error("Error in getPlaylist controller:", error);
    res.status(500).json({ success: false, message: "Error fetching playlist" });
  }
};

// Add collaborator to playlist
export const addCollaborator = async (req, res) => {
  try {
    const { id } = req.params;
    const { email, role = 'editor' } = req.body;

    const playlist = await playlistModel.findById(id);
    if (!playlist) {
      return res.status(404).json({ success: false, message: "Playlist not found" });
    }

    // Check if user is owner
    if (playlist.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Only owner can add collaborators" });
    }

    // Find user by email
    const collaborator = await userModel.findOne({ email });
    if (!collaborator) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Check if already a collaborator
    const exists = playlist.collaborators.some(c => c.userId.toString() === collaborator._id.toString());
    if (exists) {
      return res.status(409).json({ success: false, message: "User is already a collaborator" });
    }

    // Can't add owner as collaborator
    if (collaborator._id.toString() === playlist.userId.toString()) {
      return res.status(400).json({ success: false, message: "Owner cannot be added as collaborator" });
    }

    playlist.collaborators.push({
      userId: collaborator._id,
      role: role === 'viewer' ? 'viewer' : 'editor'
    });
    playlist.lastEditedBy = req.user._id;
    playlist.lastEditedAt = new Date();
    await playlist.save();

    res.json({ success: true, message: "Collaborator added successfully", playlist });

  } catch (error) {
    console.error("Error in addCollaborator controller:", error);
    res.status(500).json({ success: false, message: "Error adding collaborator" });
  }
};

// Remove collaborator from playlist
export const removeCollaborator = async (req, res) => {
  try {
    const { id, collaboratorId } = req.params;

    const playlist = await playlistModel.findById(id);
    if (!playlist) {
      return res.status(404).json({ success: false, message: "Playlist not found" });
    }

    // Check if user is owner
    if (playlist.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Only owner can remove collaborators" });
    }

    playlist.collaborators = playlist.collaborators.filter(
      c => c.userId.toString() !== collaboratorId
    );
    playlist.lastEditedBy = req.user._id;
    playlist.lastEditedAt = new Date();
    await playlist.save();

    res.json({ success: true, message: "Collaborator removed successfully", playlist });

  } catch (error) {
    console.error("Error in removeCollaborator controller:", error);
    res.status(500).json({ success: false, message: "Error removing collaborator" });
  }
};

// Delete playlist
export const deletePlaylist = async (req, res) => {
  try {
    const { id } = req.params;

    const playlist = await playlistModel.findById(id);
    if (!playlist) {
      return res.status(404).json({ success: false, message: "Playlist not found" });
    }

    // Check if user is owner
    if (playlist.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Only owner can delete playlist" });
    }

    // Delete image from Cloudinary
    try {
      const imagePublicId = playlist.image.split('/').pop().split('.')[0];
      await cloudinary.uploader.destroy(imagePublicId, { resource_type: 'image' });
    } catch (cloudinaryError) {
      console.error('Error deleting from Cloudinary:', cloudinaryError);
    }

    await playlistModel.findByIdAndDelete(id);

    res.json({ success: true, message: "Playlist deleted successfully" });

  } catch (error) {
    console.error("Error in deletePlaylist controller:", error);
    res.status(500).json({ success: false, message: "Error deleting playlist" });
  }
};

