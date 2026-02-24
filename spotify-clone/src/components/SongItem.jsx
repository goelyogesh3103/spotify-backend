import React, { useContext, useState, useEffect } from 'react'
import { PlayerContext } from '../context/PlayerContext'
import { isSongOffline, downloadSong, deleteOfflineSong } from '../services/offlineStorage'

const SongItem = ({name,image,desc,id,album,song: songProp}) => {
  const {playWithId, songs, setSelectedSongDetail} = useContext(PlayerContext)
  const [isOffline, setIsOffline] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  // Use provided song prop, or try to find it in songs array, or create fallback
  const song = songProp || songs[id] || { name, image, desc, album, id };
  const songId = song._id || song.id;

  // Check if song is available offline
  useEffect(() => {
    const checkOffline = async () => {
      if (songId) {
        const offline = await isSongOffline(songId);
        setIsOffline(offline);
      }
    };
    checkOffline();
  }, [songId]);

  const handleClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    
    // Ensure we have a valid song object with all required properties
    const songData = {
      ...song, 
      _id: song._id || song.id || id,
      name: song.name || name || 'Unknown Song',
      image: song.image || image || '',
      desc: song.desc || desc || '',
      album: song.album || album || '',
      file: song.file || '',
      duration: song.duration || '0:00',
      lyrics: song.lyrics || ''
    };
    
    console.log('SongItem: Clicked, setting selectedSongDetail', songData);
    console.log('SongItem: Original song object', song);
    console.log('SongItem: Props', { name, image, desc, id, album });
    
    // Set the selected song detail
    setSelectedSongDetail(songData);
    
    // Verify it was set
    setTimeout(() => {
      console.log('SongItem: selectedSongDetail should now be set');
    }, 100);
  }

  const handleDownloadClick = async (e) => {
    e.stopPropagation();
    
    if (!songId || !song.file) {
      alert('Song file not available');
      return;
    }

    if (isOffline) {
      // Delete offline version
      if (window.confirm('Remove this song from offline storage?')) {
        const result = await deleteOfflineSong(songId);
        if (result.success) {
          setIsOffline(false);
        }
      }
    } else {
      // Download song
      setIsDownloading(true);
      try {
        const result = await downloadSong(song);
        if (result.success) {
          setIsOffline(true);
        } else {
          alert(result.message || 'Failed to download song');
        }
      } catch (error) {
        console.error('Download error:', error);
        alert('Failed to download song');
      } finally {
        setIsDownloading(false);
      }
    }
  }

  return (
    <div onClick={handleClick} className='w-[180px] min-w-[180px] p-2 px-3 rounded cursor-pointer hover:bg-[#ffffff26] transition-colors relative group'>
      <div className='relative'>
        <img className='rounded w-full h-[180px] object-cover' src={image} alt="" />
        {/* Download button overlay */}
        <button
          onClick={handleDownloadClick}
          disabled={isDownloading}
          className={`absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 hover:bg-black/90 flex items-center justify-center transition-all ${
            isOffline ? 'text-green-400' : 'text-white'
          } ${isDownloading ? 'opacity-50 cursor-not-allowed' : 'opacity-0 group-hover:opacity-100'}`}
          title={isOffline ? 'Available offline - Click to remove' : 'Download for offline'}
        >
          {isDownloading ? (
            <span className='animate-spin text-xs'>⏳</span>
          ) : isOffline ? (
            <span className='text-xs'>✓</span>
          ) : (
            <span className='text-xs'>⬇</span>
          )}
        </button>
      </div>
      <p className='font-bold mt-2 mb-1 text-sm truncate'>{name}</p>
      <p className='text-slate-200 text-xs truncate'>{desc}</p>
      {isOffline && (
        <p className='text-green-400 text-[10px] mt-1'>Offline</p>
      )}
    </div>
  )
}

export default SongItem
