// cloudinary => store image and mp3 files
// cors => connect backend and frontend
//dotenv => stores environment variables
// express => backend apis
// mongoose => connect and manage database
// multer => upload image and mp3 files that we will get from frontend
// nodemon => create script that will easily run our project

// controllers folder => stores all api logics
// models folder => stores models that we will create using mongoose that will help us to manage the database
// routes folder => create routes for our backend

// .env stores secret key and api key


import http from 'http';
import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import songRouter from './src/routes/songRoute.js';
import connectDB from './src/config/mongodb.js';
import connectCloudinary from './src/config/cloudinary.js';
import albumRouter from './src/routes/albumRoute.js';
import authRouter from './src/routes/authRoute.js';
import userModel from './src/models/userModel.js';
import songModel from './src/models/songModel.js';
import albumModel from './src/models/albumModel.js';
import statsRouter from './src/routes/statsRoute.js';
import adminRouter from './src/routes/adminRoute.js';
import playlistRouter from './src/routes/playlistRoute.js';
import playlistModel from './src/models/playlistModel.js';
import activePlayModel from './src/models/activePlayModel.js';


// App Config
const app = express();
const port = process.env.PORT || 4000;
const getJwtSecret = () => process.env.JWT_SECRET || 'devsecret';

// Middlewares
// The order is important: parse the body first, then handle cors.
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Allow cross-origin requests from LAN and configured origins
const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // mobile apps / curl
    if (allowedOrigins.length === 0) return callback(null, true); // allow all if not configured
    if (allowedOrigins.includes(origin)) return callback(null, true);
    // allow same-hostname on different ports (e.g., LAN)
    try {
      const url = new URL(origin);
      if (allowedOrigins.some(o => {
        try {
          const u = new URL(o);
          return u.hostname === url.hostname;
        } catch { return false; }
      })) return callback(null, true);
    } catch {}
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

// DB and Cloudinary Connection
connectDB();
connectCloudinary();

// Initialising Routes
app.use("/api/song", songRouter);

app.use('/api/album', albumRouter)
app.use('/api/auth', authRouter)
app.use('/api/stats', statsRouter)
app.use('/api/admin', adminRouter)
app.use('/api/playlist', playlistRouter)

app.get('/', (req, res) => res.send("API Working"));

const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: allowedOrigins.length > 0 ? allowedOrigins : "*",
    credentials: true
  }
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token
      || socket.handshake.query?.token
      || (socket.handshake.headers?.authorization && socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.substring(7)
        : null);

    if (!token) {
      return next(new Error('Authentication error'));
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await userModel.findById(decoded.id).select('name');
    if (!user) {
      return next(new Error('Authentication error'));
    }

    socket.data.user = { id: user._id.toString(), name: user.name };
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
});

// Store active users and their current songs
const activeUsers = new Map(); // userId -> { userName, songId, songName, socketId }
// Track multiple sockets per user (for multiple tabs)
const userSockets = new Map(); // userId -> Set of socketIds

io.on('connection', (socket) => {
  const userId = socket.data.user.id;
  const userName = socket.data.user.name;
  
  console.log(`User connected: ${userName} (${userId})`);
  
  // Join user's personal room for direct updates
  socket.join(`user:${userId}`);
  
  // Track this socket for the user
  if (!userSockets.has(userId)) {
    userSockets.set(userId, new Set());
  }
  userSockets.get(userId).add(socket.id);
  
  // Handle song playing status
  socket.on('song:playing', async (payload = {}) => {
    try {
      const { songId, songName } = payload;
      
      if (!songId) return;
      
      // Update active play in database
      await activePlayModel.findOneAndUpdate(
        { userId },
        {
          userId,
          userName,
          songId,
          songName: songName || 'Unknown Song',
          lastUpdated: new Date()
        },
        { upsert: true, new: true }
      );
      
      // Check if user has other active tabs
      const userSocketSet = userSockets.get(userId);
      const otherSockets = Array.from(userSocketSet).filter(sid => sid !== socket.id);
      
      // Update in-memory map
      activeUsers.set(userId, {
        userName,
        songId,
        songName: songName || 'Unknown Song',
        socketId: socket.id
      });
      
      // Notify other tabs of the same user that a song is playing in another tab
      if (otherSockets.length > 0) {
        otherSockets.forEach(otherSocketId => {
          io.to(otherSocketId).emit('tab:playing', {
            songId,
            songName: songName || 'Unknown Song',
            isOtherTab: true
          });
        });
      }
      
      // Broadcast to all OTHER users (not same user, not sender)
      socket.broadcast.emit('user:playing', {
        userId,
        userName,
        songId,
        songName: songName || 'Unknown Song'
      });
      
    } catch (error) {
      console.error('Error handling song playing:', error);
    }
  });
  
  // Handle song paused
  socket.on('song:paused', async () => {
    try {
      console.log(`User ${userName} (${userId}) paused - syncing to other tabs`);
      
      // Notify other tabs of the same user to pause
      const userSocketSet = userSockets.get(userId);
      const otherSockets = Array.from(userSocketSet || []).filter(sid => sid !== socket.id);
      
      console.log(`Found ${otherSockets.length} other tabs for user ${userId}`);
      
      otherSockets.forEach(otherSocketId => {
        console.log(`Sending pause to socket ${otherSocketId}`);
        io.to(otherSocketId).emit('tab:paused', {
          isOtherTab: true
        });
      });
      
    } catch (error) {
      console.error('Error handling song paused:', error);
    }
  });

  // Handle song resumed
  socket.on('song:resumed', async (payload = {}) => {
    try {
      const { songId, songName } = payload;
      
      // Notify other tabs of the same user to resume
      const userSocketSet = userSockets.get(userId);
      const otherSockets = Array.from(userSocketSet || []).filter(sid => sid !== socket.id);
      
      otherSockets.forEach(otherSocketId => {
        io.to(otherSocketId).emit('tab:resumed', {
          songId,
          songName: songName || 'Unknown Song',
          isOtherTab: true
        });
      });
      
    } catch (error) {
      console.error('Error handling song resumed:', error);
    }
  });

  // Handle song stopped/paused
  socket.on('song:stopped', async () => {
    try {
      // Check if user has other active tabs playing
      const userSocketSet = userSockets.get(userId);
      const otherSockets = Array.from(userSocketSet || []).filter(sid => sid !== socket.id);
      
      // Only remove from database if no other tabs are active
      if (otherSockets.length === 0) {
        await activePlayModel.deleteOne({ userId });
        activeUsers.delete(userId);
        
        // Broadcast to all OTHER users
        socket.broadcast.emit('user:stopped', { userId });
      } else {
        // Notify other tabs that this tab stopped
        otherSockets.forEach(otherSocketId => {
          io.to(otherSocketId).emit('tab:stopped', {
            isOtherTab: true
          });
        });
      }
      
    } catch (error) {
      console.error('Error handling song stopped:', error);
    }
  });
  
  // Send current active users to newly connected user (excluding current user)
  const otherActiveUsers = Array.from(activeUsers.entries())
    .filter(([id]) => id !== userId) // Exclude current user
    .map(([id, data]) => ({
      userId: id,
      userName: data.userName,
      songId: data.songId,
      songName: data.songName
    }));
  socket.emit('active:users', otherActiveUsers);
  
  // Handle playlist editing
  socket.on('playlist:join', async (payload = {}) => {
    try {
      const { playlistId } = payload;
      if (!playlistId) return;
      
      // Join playlist room
      socket.join(`playlist:${playlistId}`);
      
      // Notify others in the playlist
      socket.to(`playlist:${playlistId}`).emit('playlist:user:joined', {
        userId,
        userName,
        playlistId
      });
      
    } catch (error) {
      console.error('Error joining playlist:', error);
    }
  });
  
  socket.on('playlist:leave', async (payload = {}) => {
    try {
      const { playlistId } = payload;
      if (!playlistId) return;
      
      socket.leave(`playlist:${playlistId}`);
      
      socket.to(`playlist:${playlistId}`).emit('playlist:user:left', {
        userId,
        userName,
        playlistId
      });
      
    } catch (error) {
      console.error('Error leaving playlist:', error);
    }
  });
  
  socket.on('playlist:song:add', async (payload = {}, ack) => {
    try {
      const { playlistId, songId } = payload;
      
      // Validate payload
      if (!playlistId || !songId) {
        console.log('Missing playlistId or songId:', { playlistId, songId });
        if (ack && typeof ack === 'function') {
          ack({ success: false, message: 'Playlist ID and Song ID required' });
        }
        return;
      }
      
      // Verify user has access to playlist
      const playlist = await playlistModel.findById(playlistId);
      if (!playlist) {
        console.log('Playlist not found:', playlistId);
        if (ack && typeof ack === 'function') {
          ack({ success: false, message: 'Playlist not found' });
        }
        return;
      }
      
      // Check if user is owner or has editor role
      const isOwner = playlist.userId.toString() === userId;
      const collaborator = playlist.collaborators.find(c => c.userId.toString() === userId);
      const canEdit = isOwner || (collaborator && collaborator.role === 'editor');
      
      if (!canEdit) {
        console.log('User does not have edit permission:', userId);
        if (ack && typeof ack === 'function') {
          ack({ success: false, message: 'Only editors can add songs to this playlist' });
        }
        return;
      }
      
      // Check if song already exists
      const songExists = playlist.songs.some(s => 
        s.songId && (s.songId.toString() === songId.toString() || s.songId.toString() === songId)
      );
      if (songExists) {
        console.log('Song already in playlist:', songId);
        if (ack && typeof ack === 'function') {
          ack({ success: false, message: 'Song already in playlist' });
        }
        return;
      }
      
      // Verify song exists
      const song = await songModel.findById(songId);
      if (!song) {
        console.log('Song not found:', songId);
        if (ack && typeof ack === 'function') {
          ack({ success: false, message: 'Song not found' });
        }
        return;
      }
      
      // Add song to playlist
      playlist.songs.push({
        songId,
        addedBy: userId,
        order: playlist.songs.length
      });
      playlist.lastEditedBy = userId;
      playlist.lastEditedAt = new Date();
      await playlist.save();
      
      console.log('Song added successfully:', { playlistId, songId, userName });
      
      // Broadcast to all users in playlist room
      io.to(`playlist:${playlistId}`).emit('playlist:updated', {
        playlistId,
        action: 'song:added',
        song: {
          songId,
          name: song?.name || 'Unknown Song',
          album: song?.album || 'Unknown Album',
          image: song?.image,
          addedBy: userId,
          addedByUserName: userName
        }
      });
      
      // Send success response
      if (ack && typeof ack === 'function') {
        ack({ success: true, message: 'Song added successfully', playlist });
      }
      
    } catch (error) {
      console.error('Error adding song to playlist:', error);
      if (ack && typeof ack === 'function') {
        ack({ success: false, message: error.message || 'Failed to add song' });
      }
    }
  });
  
  socket.on('playlist:song:remove', async (payload = {}, ack) => {
    try {
      const { playlistId, songId } = payload;
      if (!playlistId || !songId) {
        if (ack) ack({ success: false, message: 'Playlist ID and Song ID required' });
        return;
      }
      
      const playlist = await playlistModel.findById(playlistId);
      if (!playlist) {
        if (ack) ack({ success: false, message: 'Playlist not found' });
        return;
      }
      
      // Check if user is owner or has editor role
      const isOwner = playlist.userId.toString() === userId;
      const collaborator = playlist.collaborators.find(c => c.userId.toString() === userId);
      const canEdit = isOwner || (collaborator && collaborator.role === 'editor');
      
      if (!canEdit) {
        if (ack) ack({ success: false, message: 'Only editors can remove songs from this playlist' });
        return;
      }
      
      // Convert songId to string for comparison
      const songIdStr = songId.toString();
      
      // Filter out the song - handle both ObjectId and string comparisons
      playlist.songs = playlist.songs.filter(s => {
        if (!s.songId) return true; // Keep songs without songId (shouldn't happen)
        const sSongId = s.songId.toString();
        return sSongId !== songIdStr;
      });
      
      playlist.lastEditedBy = userId;
      playlist.lastEditedAt = new Date();
      await playlist.save();
      
      console.log('Song removed successfully:', { playlistId, songId: songIdStr, remainingSongs: playlist.songs.length });
      
      // Broadcast update
      io.to(`playlist:${playlistId}`).emit('playlist:updated', {
        playlistId,
        action: 'song:removed',
        songId,
        removedBy: userId,
        removedByUserName: userName
      });
      
      if (ack) ack({ success: true, playlist });
      
    } catch (error) {
      console.error('Error removing song from playlist:', error);
      if (ack) ack({ success: false, message: 'Failed to remove song' });
    }
  });
  
  socket.on('playlist:song:reorder', async (payload = {}, ack) => {
    try {
      const { playlistId, songIds } = payload; // Array of songIds in new order
      if (!playlistId || !Array.isArray(songIds)) {
        if (ack) ack({ success: false, message: 'Invalid data' });
        return;
      }
      
      const playlist = await playlistModel.findById(playlistId);
      if (!playlist) {
        if (ack) ack({ success: false, message: 'Playlist not found' });
        return;
      }
      
      // Check if user is owner or has editor role
      const isOwner = playlist.userId.toString() === userId;
      const collaborator = playlist.collaborators.find(c => c.userId.toString() === userId);
      const canEdit = isOwner || (collaborator && collaborator.role === 'editor');
      
      if (!canEdit) {
        if (ack) ack({ success: false, message: 'Only editors can reorder songs in this playlist' });
        return;
      }
      
      // Reorder songs
      const songMap = new Map(playlist.songs.map(s => [s.songId.toString(), s]));
      playlist.songs = songIds.map((songId, index) => {
        const song = songMap.get(songId);
        if (song) {
          song.order = index;
          return song;
        }
        return null;
      }).filter(Boolean);
      
      playlist.lastEditedBy = userId;
      playlist.lastEditedAt = new Date();
      await playlist.save();
      
      // Broadcast update
      io.to(`playlist:${playlistId}`).emit('playlist:updated', {
        playlistId,
        action: 'songs:reordered',
        songIds,
        reorderedBy: userId,
        reorderedByUserName: userName
      });
      
      if (ack) ack({ success: true, playlist });
      
    } catch (error) {
      console.error('Error reordering playlist:', error);
      if (ack) ack({ success: false, message: 'Failed to reorder songs' });
    }
  });
  
  socket.on('disconnect', async () => {
    console.log(`User disconnected: ${userName} (${userId})`);
    
    // Remove this socket from user's socket set
    const userSocketSet = userSockets.get(userId);
    if (userSocketSet) {
      userSocketSet.delete(socket.id);
      
      // If no more sockets for this user, remove from active users
      if (userSocketSet.size === 0) {
        userSockets.delete(userId);
        activeUsers.delete(userId);
        
        // Remove from database
        try {
          await activePlayModel.deleteOne({ userId });
        } catch (error) {
          console.error('Error removing active play on disconnect:', error);
        }
        
        // Notify others
        socket.broadcast.emit('user:stopped', { userId });
      }
    }
  });
});

server.listen(port, () => console.log(`Server started on ${port}`));


