import React, { createContext, useCallback, useEffect, useRef, useState } from "react";
import { songsData as fallbackSongs } from "../assets/assets";
import { API_URL } from "../config/api";
import { io } from "socket.io-client";
import { getOfflineSongUrl, isSongOffline } from "../services/offlineStorage";

export const PlayerContext = createContext();

const PlayerContextProvider = (props) => {

  const audioRef = useRef();
  const seekBg = useRef();
  const seekBar = useRef();
  const socketRef = useRef(null);
  const offlineUrlRef = useRef(null); // Store blob URL for offline songs
  const songsRef = useRef([]); // Ref to track current songs
  const trackRef = useRef(null); // Ref to track current track
  const playStatusRef = useRef(false); // Ref to track current play status

  const [songs, setSongs] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [track, setTrack] = useState(null);
  const [playStatus, setPlayStatus] = useState(false);
  
  // Keep refs in sync with state
  useEffect(() => {
    songsRef.current = songs;
  }, [songs]);
  
  useEffect(() => {
    trackRef.current = track;
  }, [track]);
  
  useEffect(() => {
    playStatusRef.current = playStatus;
  }, [playStatus]);
  const [isShuffle, setIsShuffle] = useState(false);
  const [isLoop, setIsLoop] = useState(false);
  const [volume, setVolume] = useState(1); // 0 to 1
  const [showQueue, setShowQueue] = useState(false);
  const [isMiniPlayer, setIsMiniPlayer] = useState(false);
  const [lyrics, setLyrics] = useState("");
  const [lyricsStatus, setLyricsStatus] = useState("idle"); // idle | loading | error | empty | loaded | unavailable
  const [time, setTime] = useState({
    currentTime: {
      second: 0,
      minute: 0
    },
    totalTime: {
      second: 0,
      minute: 0
    }
  })
  const lyricsAbortRef = useRef(null);
  const [showLyricsPane, setShowLyricsPane] = useState(false);
  const [selectedSongDetail, setSelectedSongDetail] = useState(null);
  const fetchLyrics = useCallback(async (songId, fallbackLyrics = "") => {
    if (lyricsAbortRef.current) {
      lyricsAbortRef.current.abort();
    }

    if (!songId && !fallbackLyrics) {
      setLyrics("");
      setLyricsStatus("unavailable");
      return;
    }

    if (!songId && fallbackLyrics) {
      setLyrics(fallbackLyrics);
      setLyricsStatus("loaded");
      return;
    }

    const controller = new AbortController();
    lyricsAbortRef.current = controller;
    setLyricsStatus("loading");

    try {
      const res = await fetch(`${API_URL}/api/song/${songId}/lyrics`, {
        signal: controller.signal
      });

      if (!res.ok) {
        throw new Error("Failed to load lyrics");
      }

      const data = await res.json();
      if (controller.signal.aborted) return;

      const text = data?.lyrics || "";
      setLyrics(text);
      setLyricsStatus(text ? "loaded" : "empty");
    } catch (error) {
      if (controller.signal.aborted) return;
      setLyrics("");
      setLyricsStatus("error");
    }
  }, []);

  // Fetch songs and albums from backend once on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch songs
        const songsResponse = await fetch(`${API_URL}/api/song/list`);
        const songsData = await songsResponse.json();
        const fetchedSongs = Array.isArray(songsData?.songs) ? songsData.songs : [];
        
        // Fetch albums
        const albumsResponse = await fetch(`${API_URL}/api/album/list`);
        const albumsData = await albumsResponse.json();
        const fetchedAlbums = Array.isArray(albumsData?.albums) ? albumsData.albums : [];
        
        if (fetchedSongs.length > 0) {
          setSongs(fetchedSongs);
          songsRef.current = fetchedSongs;
          setCurrentIndex(0);
          const initialTrack = fetchedSongs[0];
          setTrack(initialTrack);
          trackRef.current = initialTrack;
        } else {
          setSongs(fallbackSongs);
          songsRef.current = fallbackSongs;
          setCurrentIndex(0);
          const initialTrack = fallbackSongs[0];
          setTrack(initialTrack);
          trackRef.current = initialTrack;
        }
        
        setAlbums(fetchedAlbums);
      } catch (error) {
        // Fallback to local demo data if backend is unavailable
        setSongs(fallbackSongs);
        songsRef.current = fallbackSongs;
        setCurrentIndex(0);
        const fallbackTrack = fallbackSongs[0];
        setTrack(fallbackTrack);
        trackRef.current = fallbackTrack;
        setAlbums([]);
      }
    };
    fetchData();
  }, []);

  // Initialize Socket.IO connection - only once on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const socket = io(API_URL.replace('/api', ''), {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Socket connected for real-time features');
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected');
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
    });

    // Listen for song playing in another tab (same user)
    const handleTabPlaying = (data) => {
      // Use refs to get current values without causing re-renders
      const currentSongs = songsRef.current.length > 0 ? songsRef.current : fallbackSongs;
      const currentTrack = trackRef.current;
      const currentPlayStatus = playStatusRef.current;
      
      const songIndex = currentSongs.findIndex(s => 
        s._id === data.songId || 
        s._id?.toString() === data.songId ||
        (s._id && s._id.toString() === data.songId.toString())
      );
      
      if (songIndex >= 0) {
        const songToPlay = currentSongs[songIndex];
        const currentSongId = currentTrack?._id?.toString();
        const newSongId = songToPlay._id?.toString() || songToPlay._id;
        
        // Only switch if it's a different song
        if (currentSongId !== newSongId) {
          setCurrentIndex(songIndex);
          setTrack(songToPlay);
          trackRef.current = songToPlay;
          // Small delay to ensure track is set before playing
          setTimeout(() => {
            if (audioRef.current) {
              audioRef.current.play().catch(err => {
                console.log('Auto-play prevented:', err);
              });
              setPlayStatus(true);
              playStatusRef.current = true;
            }
          }, 200);
        } else if (!currentPlayStatus) {
          // Same song but not playing - just resume
          setTimeout(() => {
            if (audioRef.current) {
              audioRef.current.play().catch(err => {
                console.log('Auto-play prevented:', err);
              });
              setPlayStatus(true);
              playStatusRef.current = true;
            }
          }, 100);
        }
      }
    };

    socket.on('tab:playing', handleTabPlaying);

    // Listen for song paused in another tab
    const handleTabPaused = () => {
      console.log('Received tab:paused event - pausing playback');
      // Pause current playback (always pause to ensure sync)
      if (audioRef.current) {
        const wasPlaying = !audioRef.current.paused;
        audioRef.current.pause();
        setPlayStatus(false);
        console.log(`Paused playback. Was playing: ${wasPlaying}`);
      } else {
        console.warn('audioRef.current is null, cannot pause');
      }
    };

    // Listen for song resumed in another tab
    const handleTabResumed = (data) => {
      // Use refs to get current values
      const currentSongs = songsRef.current.length > 0 ? songsRef.current : fallbackSongs;
      const currentTrack = trackRef.current;
      const currentPlayStatus = playStatusRef.current;
      
      const currentSongId = currentTrack?._id?.toString();
      const newSongId = data.songId?.toString();
      
      if (currentSongId === newSongId) {
        // Same song - just resume
        if (audioRef.current && !currentPlayStatus) {
          audioRef.current.play().catch(err => {
            console.log('Auto-play prevented:', err);
          });
          setPlayStatus(true);
          playStatusRef.current = true;
        }
      } else {
        // Different song - switch to it
        const songIndex = currentSongs.findIndex(s => 
          s._id === data.songId || 
          s._id?.toString() === data.songId ||
          (s._id && s._id.toString() === data.songId.toString())
        );
        
        if (songIndex >= 0) {
          const songToPlay = currentSongs[songIndex];
          setCurrentIndex(songIndex);
          setTrack(songToPlay);
          trackRef.current = songToPlay;
          setTimeout(() => {
            if (audioRef.current) {
              audioRef.current.play().catch(err => {
                console.log('Auto-play prevented:', err);
              });
              setPlayStatus(true);
              playStatusRef.current = true;
            }
          }, 200);
        }
      }
    };

    // Listen for song stopped in another tab
    const handleTabStopped = () => {
      // Pause current playback
      if (audioRef.current && playStatusRef.current) {
        audioRef.current.pause();
        setPlayStatus(false);
        playStatusRef.current = false;
      }
    };

    socket.on('tab:paused', handleTabPaused);
    socket.on('tab:resumed', handleTabResumed);
    socket.on('tab:stopped', handleTabStopped);

    return () => {
      socket.off('tab:playing', handleTabPlaying);
      socket.off('tab:paused', handleTabPaused);
      socket.off('tab:resumed', handleTabResumed);
      socket.off('tab:stopped', handleTabStopped);
      socket.disconnect();
    };
  }, []); // Empty dependency array - only run once on mount

  // Emit song playing status when track changes and starts playing
  useEffect(() => {
    if (!socketRef.current || !track?._id || !playStatus) return;

    // Emit when track changes and is playing
    const timeoutId = setTimeout(() => {
      if (socketRef.current?.connected && track?._id && playStatus) {
        socketRef.current.emit('song:playing', {
          songId: track._id,
          songName: track.name
        });
      }
    }, 200);
    
    return () => clearTimeout(timeoutId);
  }, [track?._id, playStatus]); // Trigger on track change AND when playStatus becomes true

  // Check for offline song and update audio source
  useEffect(() => {
    const updateAudioSource = async () => {
      if (!track || !audioRef.current) return;

      const songId = track._id || track.id;
      if (!songId) {
        // Fallback to online URL
        audioRef.current.src = track.file || '';
        return;
      }

      // Check if song is available offline
      const offlineUrl = await getOfflineSongUrl(songId);
      if (!audioRef.current) {
        console.warn('Audio ref is null, cannot set source');
        return;
      }
      
      if (offlineUrl) {
        // Use offline version
        console.log('Using offline version of song:', track.name);
        // Revoke previous blob URL if exists
        if (offlineUrlRef.current) {
          URL.revokeObjectURL(offlineUrlRef.current);
        }
        offlineUrlRef.current = offlineUrl;
        audioRef.current.src = offlineUrl;
      } else {
        // Use online version
        if (offlineUrlRef.current) {
          URL.revokeObjectURL(offlineUrlRef.current);
          offlineUrlRef.current = null;
        }
        audioRef.current.src = track.file || '';
      }
    };

    updateAudioSource();

    return () => {
      // Cleanup blob URL when track changes
      if (offlineUrlRef.current) {
        URL.revokeObjectURL(offlineUrlRef.current);
        offlineUrlRef.current = null;
      }
    };
  }, [track]);

  useEffect(() => {
    const songId = track?._id;
    const fallbackLyrics = track?.lyrics;

    if (!track) {
      setLyrics("");
      setLyricsStatus("idle");
      return;
    }

    fetchLyrics(songId, fallbackLyrics);

    return () => {
      if (lyricsAbortRef.current) {
        lyricsAbortRef.current.abort();
      }
    };
  }, [track, fetchLyrics]);

  // Record plays for leaderboard tracking
  useEffect(() => {
    const songId = track?._id;
    if (!songId) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    const controller = new AbortController();
    const recordPlay = async () => {
      try {
        await fetch(`${API_URL}/api/stats/play`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ songId }),
          signal: controller.signal,
        });
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.warn('Failed to record play event', error);
        }
      }
    };

    recordPlay();
    return () => controller.abort();
  }, [track?._id]);

  const play = () => {
    if (!audioRef.current) return;
    
    // Play first
    audioRef.current.play().catch(err => {
      console.log('Play error:', err);
    });
    setPlayStatus(true);
    playStatusRef.current = true;
    
    // Emit resume event to sync with other tabs AFTER playing
    // Small delay to ensure audio actually started
    setTimeout(() => {
      if (socketRef.current?.connected && trackRef.current?._id) {
        socketRef.current.emit('song:resumed', {
          songId: trackRef.current._id,
          songName: trackRef.current.name
        });
      }
    }, 100);
  }

  const pause = () => {
    if (!audioRef.current) return;
    
    console.log('Pause button clicked - emitting song:paused event');
    
    // Pause first
    audioRef.current.pause();
    setPlayStatus(false);
    playStatusRef.current = false;
    
    // Emit pause event to sync with other tabs AFTER pausing
    // This ensures state is consistent
    if (socketRef.current?.connected) {
      socketRef.current.emit('song:paused');
      console.log('song:paused event emitted');
    } else {
      console.warn('Socket not connected, cannot sync pause');
    }
  }
  
  const stop = () => {
    if (!audioRef.current) return;
    
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    setPlayStatus(false);
    playStatusRef.current = false;
    
    // Emit stopped event to sync with other tabs
    if (socketRef.current?.connected && trackRef.current?._id) {
      socketRef.current.emit('song:stopped');
      console.log('song:stopped event emitted');
    }
  }

  const playWithId = async (index) => {
    if (index < 0 || index >= songs.length) return;
    setCurrentIndex(index);
    const nextTrack = songs[index];
    setTrack(nextTrack);
    trackRef.current = nextTrack;
    // Keep song detail in sync with the currently selected track
    setSelectedSongDetail(nextTrack);
    // Allow state to update then play
    setTimeout(() => {
      audioRef.current?.play();
      setPlayStatus(true);
      playStatusRef.current = true;
    }, 0);
  }


  const next = async () => {
    if (songs.length === 0) return;
    
    let newIndex;
    if (isShuffle) {
      // Random song, but not the same as current
      do {
        newIndex = Math.floor(Math.random() * songs.length);
      } while (newIndex === currentIndex && songs.length > 1);
    } else {
      if (currentIndex < songs.length - 1) {
        newIndex = currentIndex + 1;
      } else if (isLoop) {
        // Loop back to start
        newIndex = 0;
      } else {
        return; // End of playlist
      }
    }
    
    setCurrentIndex(newIndex);
    const nextTrack = songs[newIndex];
    setTrack(nextTrack);
    trackRef.current = nextTrack;
    setTimeout(() => {
      audioRef.current?.play();
      setPlayStatus(true);
      playStatusRef.current = true;
    }, 0);
  }
  
  const previous = async () => {
    if (songs.length === 0) return;
    
    let newIndex;
    if (isShuffle) {
      // Random song, but not the same as current
      do {
        newIndex = Math.floor(Math.random() * songs.length);
      } while (newIndex === currentIndex && songs.length > 1);
    } else {
      if (currentIndex > 0) {
        newIndex = currentIndex - 1;
      } else if (isLoop) {
        // Loop to end
        newIndex = songs.length - 1;
      } else {
        return; // Beginning of playlist
      }
    }
    
    setCurrentIndex(newIndex);
    const prevTrack = songs[newIndex];
    setTrack(prevTrack);
    trackRef.current = prevTrack;
    setTimeout(() => {
      audioRef.current?.play();
      setPlayStatus(true);
      playStatusRef.current = true;
    }, 0);
  }

  const seekSong = async (e) => {
    if (!audioRef.current || !seekBg.current) return;
    audioRef.current.currentTime = ((e.nativeEvent.offsetX / seekBg.current.offsetWidth) * audioRef.current.duration)
  }

  // Handle volume changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume])

  // Handle loop functionality
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.loop = isLoop;
    }
  }, [isLoop])

  // Handle end of track - auto play next or loop
  useEffect(() => {
    if (!audioRef.current) return;
    
    const handleEnded = () => {
      if (isLoop && !isShuffle) {
        // If loop is on (and not shuffle), restart current song
        audioRef.current.currentTime = 0;
        audioRef.current.play();
      } else if (songs.length > 0) {
        // Otherwise play next (which handles shuffle/loop logic)
        let newIndex;
        if (isShuffle) {
          do {
            newIndex = Math.floor(Math.random() * songs.length);
          } while (newIndex === currentIndex && songs.length > 1);
        } else {
          if (currentIndex < songs.length - 1) {
            newIndex = currentIndex + 1;
          } else if (isLoop) {
            newIndex = 0;
          } else {
            return; // End of playlist
          }
        }
        
        setCurrentIndex(newIndex);
        const endedTrack = songs[newIndex];
        setTrack(endedTrack);
        trackRef.current = endedTrack;
        setTimeout(() => {
          audioRef.current?.play();
          setPlayStatus(true);
          playStatusRef.current = true;
        }, 0);
      }
    };
    
    audioRef.current.addEventListener('ended', handleEnded);
    return () => {
      if (audioRef.current) {
        audioRef.current.removeEventListener('ended', handleEnded);
      }
    };
  }, [isLoop, isShuffle, currentIndex, songs.length, songs])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!audioRef.current) return;
      audioRef.current.ontimeupdate = () => {
        if (!audioRef.current || !audioRef.current.duration) return;

        const current = audioRef.current.currentTime;
        const duration = audioRef.current.duration;
        const progress = Math.floor((current / duration) * 100);

        if (seekBar.current) {
          seekBar.current.style.width = `${progress}%`;
        }

        setTime({
          currentTime: {
            second: Math.floor(current % 60),
            minute: Math.floor(current / 60)
          },
          totalTime: {
            second: Math.floor(duration % 60),
            minute: Math.floor(duration / 60)
          }
        })
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [audioRef])

  const toggleShuffle = () => setIsShuffle(!isShuffle);
  const toggleLoop = () => setIsLoop(!isLoop);
  const seekTo = (percentage) => {
    if (!audioRef.current || !audioRef.current.duration) return;
    const clamped = Math.max(0, Math.min(1, percentage));
    audioRef.current.currentTime = clamped * audioRef.current.duration;
  };
  const setVolumeLevel = (level) => {
    const clampedVolume = Math.max(0, Math.min(1, level));
    setVolume(clampedVolume);
  };
  const toggleMute = () => {
    if (volume > 0) {
      setVolume(0);
    } else {
      setVolume(1);
    }
  };
  const toggleQueue = () => setShowQueue(!showQueue);

  const contextValue = {
    audioRef,
    seekBar,
    seekBg,
    track, setTrack,
    playStatus, setPlayStatus,
    time, setTime,
    play, pause, stop,
    playWithId,
    previous, next,
    seekSong,
    songs,
    albums,
    searchQuery,
    setSearchQuery,
    isShuffle,
    isLoop,
    volume,
    showQueue,
    currentIndex,
    isMiniPlayer,
    setIsMiniPlayer,
    toggleShuffle,
    toggleLoop,
    seekTo,
    setVolumeLevel,
    toggleMute,
    toggleQueue,
    lyrics,
    lyricsStatus,
    fetchLyrics,
    showLyricsPane,
    setShowLyricsPane,
    selectedSongDetail,
    setSelectedSongDetail
  }

  return (
    <PlayerContext.Provider value={contextValue}>
      {props.children}
      <audio ref={audioRef} src={track?.file} preload="auto"></audio>
    </PlayerContext.Provider>
  )
}
export default PlayerContextProvider;