// IndexedDB service for offline song storage

const DB_NAME = 'spotify_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'songs';

let db = null;

// Initialize IndexedDB
const initDB = () => {
  return new Promise((resolve, reject) => {
    if (db) {
      resolve(db);
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('IndexedDB error:', request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const objectStore = database.createObjectStore(STORE_NAME, { keyPath: 'songId' });
        objectStore.createIndex('songId', 'songId', { unique: true });
        objectStore.createIndex('name', 'name', { unique: false });
      }
    };
  });
};

// Download and store a song offline
export const downloadSong = async (song) => {
  try {
    const database = await initDB();
    
    // Check if already downloaded
    const existing = await getOfflineSong(song._id || song.id);
    if (existing) {
      return { success: true, message: 'Song already downloaded', song: existing };
    }

    // Fetch the audio file
    const audioUrl = song.file;
    const response = await fetch(audioUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch audio: ${response.statusText}`);
    }

    const blob = await response.blob();
    
    // Convert blob to base64 for storage
    const reader = new FileReader();
    const base64Promise = new Promise((resolve, reject) => {
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
    });
    reader.readAsDataURL(blob);

    const base64Data = await base64Promise;

    // Store song metadata and audio data
    const songData = {
      songId: song._id || song.id,
      name: song.name,
      desc: song.desc,
      album: song.album,
      image: song.image,
      duration: song.duration,
      lyrics: song.lyrics || '',
      file: song.file, // Store original URL for reference
      audioData: base64Data,
      downloadedAt: new Date().toISOString()
    };

    const transaction = database.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    await store.put(songData);

    return { success: true, message: 'Song downloaded successfully', song: songData };
  } catch (error) {
    console.error('Error downloading song:', error);
    return { success: false, message: error.message || 'Failed to download song' };
  }
};

// Get offline song by ID
export const getOfflineSong = async (songId) => {
  try {
    const database = await initDB();
    const transaction = database.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    return new Promise((resolve, reject) => {
      const request = store.get(songId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error getting offline song:', error);
    return null;
  }
};

// Check if song is available offline
export const isSongOffline = async (songId) => {
  const song = await getOfflineSong(songId);
  return song !== null;
};

// Get offline song URL (creates blob URL from stored data)
export const getOfflineSongUrl = async (songId) => {
  try {
    const song = await getOfflineSong(songId);
    if (!song || !song.audioData) {
      return null;
    }

    // Convert base64 to blob
    const response = await fetch(song.audioData);
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  } catch (error) {
    console.error('Error creating offline song URL:', error);
    return null;
  }
};

// Get all offline songs
export const getAllOfflineSongs = async () => {
  try {
    const database = await initDB();
    const transaction = database.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error('Error getting all offline songs:', error);
    return [];
  }
};

// Delete offline song
export const deleteOfflineSong = async (songId) => {
  try {
    const database = await initDB();
    const transaction = database.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    
    // Get song first to revoke blob URL if needed
    const song = await getOfflineSong(songId);
    
    await store.delete(songId);
    
    return { success: true, message: 'Song deleted from offline storage' };
  } catch (error) {
    console.error('Error deleting offline song:', error);
    return { success: false, message: error.message || 'Failed to delete song' };
  }
};

// Get storage usage estimate
export const getStorageUsage = async () => {
  try {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      const estimate = await navigator.storage.estimate();
      return {
        quota: estimate.quota,
        usage: estimate.usage,
        usageDetails: estimate.usageDetails
      };
    }
    return null;
  } catch (error) {
    console.error('Error getting storage usage:', error);
    return null;
  }
};

