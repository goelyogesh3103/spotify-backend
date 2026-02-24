import { v2 as cloudinary } from 'cloudinary';
import songModel from '../models/songModel.js';
import albumModel from '../models/albumModel.js';

// Admin: Add song (can add without ownership restrictions)
export const adminAddSong = async (req, res) => {
    try {
        const name = req.body.name;
        const desc = req.body.desc;
        const album = req.body.album;
        const audioFile = req.files.audio[0];
        const imageFile = req.files.image[0];
        const lyrics = typeof req.body.lyrics === 'string' ? req.body.lyrics.trim() : "";

        const audioUpload = await cloudinary.uploader.upload(audioFile.path, { resource_type: "video" });
        const imageUpload = await cloudinary.uploader.upload(imageFile.path, { resource_type: "image" });

        // Check if the same audio file URL already exists
        const existingFile = await songModel.findOne({ 
            file: audioUpload.secure_url 
        });

        if (existingFile) {
            try {
                await cloudinary.uploader.destroy(audioUpload.public_id, { resource_type: 'video' });
                await cloudinary.uploader.destroy(imageUpload.public_id, { resource_type: 'image' });
            } catch (cleanupError) {
                console.error('Error cleaning up duplicate upload:', cleanupError);
            }
            
            return res.status(409).json({ 
                success: false, 
                message: "This audio file has already been uploaded. Please use a different file." 
            });
        }

        const duration = `${Math.floor(audioUpload.duration / 60)}:${Math.floor(audioUpload.duration % 60).toString().padStart(2, '0')}`;

        const songData = {
            name: name.trim(),
            desc: desc.trim(),
            album: album.trim(),
            image: imageUpload.secure_url,
            file: audioUpload.secure_url,
            duration,
            userId: req.user._id,
            lyrics
        };

        const song = new songModel(songData);
        await song.save();

        res.status(201).json({ success: true, message: "Song added successfully!", song });

    } catch (error) {
        console.error("Error in adminAddSong controller:", error);
        res.status(500).json({ success: false, message: "Error adding song. Please try again." });
    }
}

// Admin: Delete any song
export const adminDeleteSong = async (req, res) => {
    try {
        // Get songId from params (URL) or body (POST request)
        const songId = req.params.id || req.body.id;

        console.log('Admin delete song - ID:', songId, 'Params:', req.params, 'Body:', req.body);

        if (!songId) {
            return res.status(400).json({ success: false, message: "Song ID is required" });
        }

        const song = await songModel.findById(songId);
        if (!song) {
            console.log('Song not found with ID:', songId);
            return res.status(404).json({ success: false, message: "Song not found" });
        }

        console.log('Found song to delete:', song.name);

        // Delete from Cloudinary
        try {
            const imagePublicId = song.image.split('/').pop().split('.')[0];
            const audioPublicId = song.file.split('/').pop().split('.')[0];
            
            console.log('Deleting from Cloudinary - Image:', imagePublicId, 'Audio:', audioPublicId);
            
            await cloudinary.uploader.destroy(imagePublicId, { resource_type: 'image' });
            await cloudinary.uploader.destroy(audioPublicId, { resource_type: 'video' });
            
            console.log('Successfully deleted from Cloudinary');
        } catch (cloudinaryError) {
            console.error('Error deleting from Cloudinary:', cloudinaryError);
            // Continue with database deletion even if Cloudinary fails
        }

        await songModel.findByIdAndDelete(songId);
        console.log('Song deleted from database successfully');

        res.json({ success: true, message: "Song deleted successfully" });

    } catch (error) {
        console.error("Error in adminDeleteSong controller:", error);
        res.status(500).json({ 
            success: false, 
            message: "An error occurred while deleting the song",
            error: error.message 
        });
    }
}

// Admin: Get all songs
export const adminGetAllSongs = async (req, res) => {
    try {
        const allSongs = await songModel.find({}).populate('userId', 'name email').sort({ createdAt: -1 });
        res.json({ success: true, songs: allSongs });
    } catch (error) {
        console.error("Error in adminGetAllSongs controller:", error);
        res.status(500).json({ success: false, message: "Error fetching songs." });
    }
}

// Admin: Add playlist (album)
export const adminAddPlaylist = async (req, res) => {
    try {
        const { name, desc, bgColour } = req.body;
        const imageFile = req.file;

        if (!imageFile) {
            return res.status(400).json({ success: false, message: "Image file is required." });
        }

        const imageUpload = await cloudinary.uploader.upload(imageFile.path, { resource_type: "image" });

        // Check if the same image file URL already exists
        const existingFile = await albumModel.findOne({ 
            image: imageUpload.secure_url 
        });

        if (existingFile) {
            try {
                await cloudinary.uploader.destroy(imageUpload.public_id, { resource_type: 'image' });
            } catch (cleanupError) {
                console.error('Error cleaning up duplicate upload:', cleanupError);
            }
            
            return res.status(409).json({ 
                success: false, 
                message: "This image file has already been uploaded. Please use a different file." 
            });
        }

        const albumData = {
            name: name.trim(),
            desc: desc.trim(),
            bgColour: bgColour.trim(),
            image: imageUpload.secure_url,
            userId: req.user._id
        };

        const album = new albumModel(albumData);
        await album.save();

        res.status(201).json({ success: true, message: "Playlist added successfully", album });

    } catch (error) {
        console.error("Error in adminAddPlaylist controller:", error);
        res.status(500).json({ success: false, message: "Error adding playlist" });
    }
}

// Admin: Delete playlist (album)
export const adminDeletePlaylist = async (req, res) => {
    try {
        const albumId = req.body.id || req.params.id;
        
        if (!albumId) {
            return res.status(400).json({ success: false, message: "Playlist ID is required" });
        }

        const album = await albumModel.findById(albumId);
        if (!album) {
            return res.status(404).json({ success: false, message: "Playlist not found" });
        }

        // Delete image from Cloudinary
        try {
            const imagePublicId = album.image.split('/').pop().split('.')[0];
            await cloudinary.uploader.destroy(imagePublicId, { resource_type: 'image' });
        } catch (cloudinaryError) {
            console.error('Error deleting from Cloudinary:', cloudinaryError);
            // Continue with database deletion even if Cloudinary fails
        }

        // Delete all songs in this album/playlist
        await songModel.deleteMany({ album: album.name });

        await albumModel.findByIdAndDelete(albumId);

        res.json({ success: true, message: "Playlist deleted successfully" });

    } catch (error) {
        console.error("Error in adminDeletePlaylist controller:", error);
        res.status(500).json({ success: false, message: "Error deleting playlist" });
    }
}

// Admin: Get all playlists (albums)
export const adminGetAllPlaylists = async (req, res) => {
    try {
        const allAlbums = await albumModel.find({}).populate('userId', 'name email').sort({ createdAt: -1 });
        res.json({ success: true, playlists: allAlbums });
    } catch (error) {
        console.error("Error in adminGetAllPlaylists controller:", error);
        res.status(500).json({ success: false, message: "Error fetching playlists." });
    }
}

