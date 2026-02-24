import express from 'express';
import { authenticate } from '../middleware/auth.js';
import upload from '../middleware/multer.js';
import {
  createPlaylist,
  getUserPlaylists,
  getPublicPlaylists,
  getPlaylist,
  addCollaborator,
  removeCollaborator,
  deletePlaylist
} from '../controllers/playlistController.js';

const playlistRouter = express.Router();

// All routes require authentication except public playlists
playlistRouter.post('/create', authenticate, upload.single('image'), createPlaylist);
playlistRouter.get('/my-playlists', authenticate, getUserPlaylists);
playlistRouter.get('/public', getPublicPlaylists);
playlistRouter.get('/:id', authenticate, getPlaylist);
playlistRouter.post('/:id/collaborators', authenticate, addCollaborator);
playlistRouter.delete('/:id/collaborators/:collaboratorId', authenticate, removeCollaborator);
playlistRouter.delete('/:id', authenticate, deletePlaylist);

export default playlistRouter;


