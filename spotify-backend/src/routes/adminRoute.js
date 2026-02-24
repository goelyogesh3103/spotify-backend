import express from 'express';
import { requireAdmin } from '../middleware/adminAuth.js';
import upload from '../middleware/multer.js';
import {
    adminAddSong,
    adminDeleteSong,
    adminGetAllSongs,
    adminAddPlaylist,
    adminDeletePlaylist,
    adminGetAllPlaylists
} from '../controllers/adminController.js';

const adminRouter = express.Router();

// All routes require admin authentication
adminRouter.use(requireAdmin);

// Song management routes
adminRouter.post('/songs/add', upload.fields([{name:'image', maxCount:1}, {name:'audio', maxCount:1}]), adminAddSong);
adminRouter.get('/songs', adminGetAllSongs);
adminRouter.delete('/songs/:id', adminDeleteSong);
adminRouter.post('/songs/delete', adminDeleteSong); // Alternative endpoint

// Playlist (Album) management routes
adminRouter.post('/playlists/add', upload.single('image'), adminAddPlaylist);
adminRouter.get('/playlists', adminGetAllPlaylists);
adminRouter.delete('/playlists/:id', adminDeletePlaylist);
adminRouter.post('/playlists/delete', adminDeletePlaylist); // Alternative endpoint

export default adminRouter;


