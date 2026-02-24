import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { API_URL } from '../config/api';
import Navbar from './Navbar';
import SongItem from './SongItem';

const CollaborativePlaylistEditor = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [playlist, setPlaylist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const [collaborators, setCollaborators] = useState([]);
  const [activeCollaborators, setActiveCollaborators] = useState([]);
  const [songs, setSongs] = useState([]);
  const [showAddSong, setShowAddSong] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const socketRef = useRef(null);
  const isFetchingRef = useRef(false); // Prevent infinite loops

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    // Initialize socket
    const socketInstance = io(API_URL.replace('/api', ''), {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    socketRef.current = socketInstance;
    setSocket(socketInstance);

    // Join playlist room
    socketInstance.emit('playlist:join', { playlistId: id });

    // Listen for playlist updates
    socketInstance.on('playlist:updated', (data) => {
      if (data.playlistId === id) {
        // Small delay to ensure backend has saved
        setTimeout(() => {
          fetchPlaylist();
        }, 100);
      }
    });

    socketInstance.on('playlist:user:joined', (data) => {
      if (data.playlistId === id) {
        setActiveCollaborators(prev => {
          if (!prev.find(c => c.userId === data.userId)) {
            return [...prev, { userId: data.userId, userName: data.userName }];
          }
          return prev;
        });
      }
    });

    socketInstance.on('playlist:user:left', (data) => {
      if (data.playlistId === id) {
        setActiveCollaborators(prev => prev.filter(c => c.userId !== data.userId));
      }
    });

    return () => {
      socketInstance.emit('playlist:leave', { playlistId: id });
      socketInstance.disconnect();
    };
  }, [id, navigate]);

  const fetchPlaylist = async () => {
    if (isFetchingRef.current) return; // Prevent concurrent fetches
    isFetchingRef.current = true;
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/playlist/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (data.success) {
        setPlaylist(data.playlist);
        // Filter out duplicate songs and invalid entries (including null/empty song references)
        const validSongs = (data.playlist.songs || []).filter((item, index, self) => {
          if (!item || !item.songId) return false;
          
          const song = item.songId;
          
          // If song is null (deleted song), filter it out
          if (song === null || song === undefined) return false;
          
          // Check if song is populated with actual data
          if (typeof song === 'object') {
            // Must have at least _id or name to be valid
            if (!song._id && !song.id && !song.name) {
              return false; // Empty object or null reference
            }
          }
          
          const songId = song?._id?.toString() || song?.id?.toString() || song?.toString();
          if (!songId) return false;
          
          // Check for duplicates by comparing songId
          const firstIndex = self.findIndex(s => {
            if (!s || !s.songId) return false;
            const sSong = s.songId;
            if (sSong === null || sSong === undefined) return false;
            const sId = sSong?._id?.toString() || sSong?.id?.toString() || sSong?.toString();
            return sId && sId === songId;
          });
          return firstIndex === index; // Only keep first occurrence
        });
        setSongs(validSongs);
        setCollaborators(data.playlist.collaborators || []);
      }
    } catch (error) {
      console.error('Error fetching playlist:', error);
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  };

  useEffect(() => {
    fetchPlaylist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Deduplicate songs and filter invalid entries - MUST be before any early returns
  const uniqueSongs = useMemo(() => {
    // First, filter out entries with missing, null, or invalid songId
    const validSongs = songs.filter(item => {
      if (!item || !item.songId) return false;
      
      const song = item.songId;
      
      // If song is null (deleted song), filter it out
      if (song === null || song === undefined) return false;
      
      // Check if song is populated with actual data
      if (typeof song === 'object') {
        // Must have at least _id or name to be valid
        if (!song._id && !song.id && !song.name) {
          return false; // Empty object or null reference
        }
      }
      
      const songId = song?._id?.toString() || song?.id?.toString() || song?.toString();
      return !!songId; // Must have a valid songId
    });
    
    // Then deduplicate by songId
    return validSongs.filter((item, index, self) => {
      const song = item.songId;
      if (song === null || song === undefined) return false;
      
      const songId = song?._id?.toString() || song?.id?.toString() || song?.toString();
      if (!songId) return false;
      
      const firstIndex = self.findIndex(s => {
        const sSong = s.songId;
        if (sSong === null || sSong === undefined) return false;
        const sId = sSong?._id?.toString() || sSong?.id?.toString() || sSong?.toString();
        return sId && sId === songId;
      });
      return firstIndex === index;
    });
  }, [songs]);

  const fetchAllSongs = useCallback(async (query = '', currentSongs = []) => {
    try {
      const res = await fetch(`${API_URL}/api/song/list`);
      const data = await res.json();
      if (data.success && data.songs) {
        // Filter out songs already in playlist
        const playlistSongIds = currentSongs.map(s => 
          s.songId?._id?.toString() || s.songId?.toString() || s.songId
        );
        const availableSongs = data.songs.filter(song => {
          const songId = song._id?.toString() || song._id;
          return !playlistSongIds.includes(songId);
        });
        
        if (query.trim()) {
          // Filter by search query
          const filtered = availableSongs.filter(song =>
            song.name.toLowerCase().includes(query.toLowerCase()) ||
            song.album.toLowerCase().includes(query.toLowerCase())
          );
          setSearchResults(filtered);
        } else {
          // Show all available songs when no search query
          setSearchResults(availableSongs);
        }
      }
    } catch (error) {
      console.error('Error fetching songs:', error);
      setSearchResults([]);
    }
  }, []); // Remove songs dependency to prevent infinite loop

  useEffect(() => {
    if (showAddSong) {
      // Fetch all songs when Add Song panel is opened
      fetchAllSongs(searchQuery, songs);
    } else {
      setSearchResults([]);
      setSearchQuery('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAddSong]); // Only depend on showAddSong

  useEffect(() => {
    if (!showAddSong) return;
    
    const timeoutId = setTimeout(() => {
      fetchAllSongs(searchQuery, songs);
    }, 300);

    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]); // Only depend on searchQuery to avoid infinite loop

  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/api/auth/me`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          setCurrentUserId(data.user.id);
        }
      } catch (error) {
        console.error('Error fetching user info:', error);
      }
    };
    fetchUserInfo();
  }, []);

  const handleAddSong = async (songId) => {
    if (!socketRef.current || !socketRef.current.connected) {
      alert('Connection error. Please refresh the page.');
      return;
    }

    try {
      socketRef.current.emit('playlist:song:add', { playlistId: id, songId }, (response) => {
        if (response && response.success) {
          // Remove the added song from search results immediately
          setSearchResults(prev => prev.filter(song => 
            (song._id?.toString() || song._id) !== (songId?.toString() || songId)
          ));
          // Don't call fetchPlaylist here - let the socket event handle it
          // The socket 'playlist:updated' event will trigger fetchPlaylist
        } else {
          alert(response?.message || 'Failed to add song');
        }
      });
    } catch (error) {
      console.error('Error adding song:', error);
      alert('Failed to add song. Please try again.');
    }
  };

  const handleRemoveSong = async (songId) => {
    if (!socketRef.current || !socketRef.current.connected) {
      alert('Connection error. Please refresh the page.');
      return;
    }

    if (!window.confirm('Remove this song from the playlist?')) return;

    try {
      // Ensure songId is a string
      const songIdStr = songId?.toString() || songId;
      
      socketRef.current.emit('playlist:song:remove', { playlistId: id, songId: songIdStr }, (response) => {
        if (response && response.success) {
          // Don't call fetchPlaylist here - let the socket event handle it
          // The socket 'playlist:updated' event will trigger fetchPlaylist
        } else {
          console.error('Remove song response:', response);
          alert(response?.message || 'Failed to remove song');
        }
      });
    } catch (error) {
      console.error('Error removing song:', error);
      alert('Failed to remove song. Please try again.');
    }
  };

  const handleAddCollaborator = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const email = formData.get('email');

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/playlist/${id}/collaborators`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email })
      });

      const data = await res.json();
      if (data.success) {
        alert('Collaborator added successfully!');
        fetchPlaylist();
      } else {
        alert(data.message || 'Failed to add collaborator');
      }
    } catch (error) {
      console.error('Error adding collaborator:', error);
      alert('Failed to add collaborator');
    }
  };

  if (loading) {
    return (
      <>
        <Navbar />
        <div className='flex items-center justify-center min-h-[60vh]'>
          <div className='text-center'>
            <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-green-500 mx-auto mb-4'></div>
            <p className='text-white/60'>Loading playlist...</p>
          </div>
        </div>
      </>
    );
  }

  if (!playlist) {
    return (
      <>
        <Navbar />
        <div className='flex items-center justify-center min-h-[60vh]'>
          <p className='text-white/60'>Playlist not found</p>
        </div>
      </>
    );
  }

  const isOwner = currentUserId && playlist.userId && (
    playlist.userId._id?.toString() === currentUserId || 
    playlist.userId.toString() === currentUserId
  );
  const canEdit = isOwner || (currentUserId && playlist.collaborators && playlist.collaborators.some(c => {
    const collaboratorUserId = c.userId?._id?.toString() || c.userId?.toString();
    return collaboratorUserId === currentUserId && c.role === 'editor';
  }));

  return (
    <>
      <Navbar />
      <div className='mt-4 px-4 max-w-7xl mx-auto'>
        <div className='mb-4'>
          <div className='flex items-center gap-3 mb-3'>
            <img src={playlist.image} alt={playlist.name} className='w-24 h-24 rounded-xl object-cover flex-shrink-0' />
            <div className='flex-1 min-w-0'>
              <h1 className='text-3xl font-bold text-white mb-1 truncate'>{playlist.name}</h1>
              <p className='text-white/60 mb-1 truncate'>{playlist.desc}</p>
              <div className='flex items-center gap-3 text-sm text-white/60 flex-wrap'>
                <span>Owner: {playlist.userId?.name || 'Unknown'}</span>
                <span>•</span>
                <span>{uniqueSongs.length} songs</span>
                {activeCollaborators.length > 0 && (
                  <>
                    <span>•</span>
                    <span className='text-green-400'>
                      {activeCollaborators.length} {activeCollaborators.length === 1 ? 'user' : 'users'} editing
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Active Collaborators */}
          {activeCollaborators.length > 0 && (
            <div className='flex items-center gap-2 mb-3'>
              <span className='text-white/60 text-sm'>Active editors:</span>
              {activeCollaborators.map(c => (
                <div key={c.userId} className='flex items-center gap-1 px-2 py-1 bg-green-500/20 rounded-full'>
                  <span className='relative flex h-2 w-2'>
                    <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75'></span>
                    <span className='relative inline-flex rounded-full h-2 w-2 bg-green-400'></span>
                  </span>
                  <span className='text-green-400 text-sm'>{c.userName}</span>
                </div>
              ))}
            </div>
          )}

          {/* Collaborators List */}
          {isOwner && (
            <div className='mb-3'>
              <h3 className='text-white font-semibold mb-2 text-sm'>Collaborators</h3>
              <div className='flex flex-wrap gap-2 mb-2'>
                {collaborators
                  .filter(c => c.userId) // Filter out collaborators with missing userId
                  .map(c => {
                    const collaboratorId = c.userId?._id || c.userId?.id || c.userId;
                    return (
                      <div key={collaboratorId} className='flex items-center gap-2 px-3 py-1 bg-[#0f1418] rounded-lg border border-white/10'>
                        <span className='text-white text-sm'>{c.userId?.name || 'Unknown'}</span>
                        <span className='text-white/40 text-xs'>({c.role || 'editor'})</span>
                        <button
                          onClick={async () => {
                            if (!window.confirm('Remove this collaborator?')) return;
                            try {
                              const token = localStorage.getItem('token');
                              const res = await fetch(`${API_URL}/api/playlist/${id}/collaborators/${collaboratorId}`, {
                                method: 'DELETE',
                                headers: { 'Authorization': `Bearer ${token}` }
                              });
                              const data = await res.json();
                              if (data.success) {
                                fetchPlaylist();
                              } else {
                                alert(data.message);
                              }
                            } catch (error) {
                              alert('Failed to remove collaborator');
                            }
                          }}
                          className='text-red-400 hover:text-red-300 text-xs'
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
              </div>
              <form onSubmit={handleAddCollaborator} className='flex gap-2'>
                <input
                  type='email'
                  name='email'
                  placeholder='Add collaborator by email'
                  className='flex-1 bg-[#121921] border border-white/10 rounded-lg px-3 py-2 text-white placeholder:text-white/40 text-sm'
                  required
                />
                <button
                  type='submit'
                  className='px-4 py-2 bg-green-500 text-black font-semibold rounded-lg hover:bg-green-400 text-sm'
                >
                  Add
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Songs List */}
        <div className='mb-4'>
          <div className='flex justify-between items-center mb-3'>
            <h2 className='text-xl font-bold text-white'>Songs ({uniqueSongs.length})</h2>
            {canEdit && (
              <button
                onClick={() => setShowAddSong(!showAddSong)}
                className='px-4 py-2 bg-green-500 text-black font-semibold rounded-lg hover:bg-green-400 text-sm'
              >
                {showAddSong ? 'Cancel' : '+ Add Song'}
              </button>
            )}
          </div>

          {/* Add Song Search */}
          {showAddSong && canEdit && (
            <div className='mb-4 p-3 bg-[#0f1418] rounded-xl border border-white/10'>
              <input
                type='text'
                placeholder='Search songs... (or browse all available songs below)'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className='w-full bg-[#121921] border border-white/10 rounded-lg px-3 py-2 text-white placeholder:text-white/40 mb-3 text-sm'
              />
              {searchResults.length > 0 ? (
                <div className='space-y-2 max-h-80 overflow-y-auto'>
                  <p className='text-white/60 text-xs mb-2'>
                    {searchQuery.trim() 
                      ? `Found ${searchResults.length} song${searchResults.length !== 1 ? 's' : ''}` 
                      : `Showing ${searchResults.length} available song${searchResults.length !== 1 ? 's' : ''}`
                    }
                  </p>
                  {searchResults.map(song => (
                    <div
                      key={song._id}
                      className='flex items-center justify-between p-2 bg-[#121921] rounded-lg border border-white/5 hover:border-white/10 transition-colors'
                    >
                      <div className='flex items-center gap-2 flex-1 min-w-0'>
                        <img src={song.image} alt={song.name} className='w-10 h-10 rounded object-cover flex-shrink-0' />
                        <div className='flex-1 min-w-0'>
                          <p className='text-white font-medium truncate text-sm'>{song.name}</p>
                          <p className='text-white/60 text-xs truncate'>{song.album}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleAddSong(song._id)}
                        className='px-3 py-1.5 bg-green-500 text-black font-semibold rounded-lg hover:bg-green-400 text-xs flex-shrink-0 transition-colors'
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              ) : showAddSong && searchQuery.trim() ? (
                <div className='text-center py-6'>
                  <p className='text-white/60 text-sm'>No songs found matching "{searchQuery}"</p>
                </div>
              ) : showAddSong ? (
                <div className='text-center py-6'>
                  <div className='animate-spin rounded-full h-6 w-6 border-b-2 border-green-500 mx-auto mb-2'></div>
                  <p className='text-white/60 text-sm'>Loading songs...</p>
                </div>
              ) : null}
            </div>
          )}

          {/* Songs Grid */}
          {uniqueSongs.length === 0 ? (
            <div className='text-center py-8'>
              <p className='text-white/60'>No songs in this playlist yet</p>
            </div>
          ) : (
            <div className='grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3'>
              {uniqueSongs.map((item, index) => {
                const song = item.songId;
                const songId = song?._id || song?.id || item.songId;
                
                if (!song) {
                  return null; // Skip rendering if song is missing
                }
                
                return (
                  <div key={`${songId}-${index}`} className='relative group'>
                    <SongItem
                      name={song.name || 'Unknown Song'}
                      desc={song.desc || song.album || ''}
                      id={index}
                      image={song.image || ''}
                      album={song.album || 'Unknown Album'}
                      song={song} // Pass the full song object
                    />
                    {canEdit && (
                      <button
                        onClick={() => handleRemoveSong(songId)}
                        className='absolute top-1 right-1 w-6 h-6 bg-red-500/90 hover:bg-red-500 rounded-full flex items-center justify-center text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity z-10'
                        title='Remove song'
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default CollaborativePlaylistEditor;

