import express from 'express'
import { addAlbum,listAlbum,removeAlbum, getUserAlbums } from '../controllers/albumcontroller.js'
import upload from '../middleware/multer.js'
import { optionalAuth, authenticate } from '../middleware/auth.js'

const albumRouter= express.Router();

albumRouter.post('/add', authenticate, upload.single('image'), addAlbum);
albumRouter.get('/list', listAlbum);
albumRouter.post('/remove', removeAlbum);
albumRouter.get('/my-uploads', authenticate, getUserAlbums);

export default albumRouter;