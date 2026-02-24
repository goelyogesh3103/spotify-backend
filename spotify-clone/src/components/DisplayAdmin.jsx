import React, { useEffect, useState } from 'react'
import Navbar from './Navbar'
import { API_URL } from '../config/api'
import { useNavigate } from 'react-router-dom'

const DisplayAdmin = () => {
  const navigate = useNavigate()
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('songs') // 'songs' or 'playlists'
  
  // Songs state
  const [songs, setSongs] = useState([])
  const [songsLoading, setSongsLoading] = useState(false)
  
  // Playlists state
  const [playlists, setPlaylists] = useState([])
  const [playlistsLoading, setPlaylistsLoading] = useState(false)
  
  // Form states for adding
  const [showAddSongForm, setShowAddSongForm] = useState(false)
  const [showAddPlaylistForm, setShowAddPlaylistForm] = useState(false)
  
  // Song form fields
  const [songForm, setSongForm] = useState({
    name: '',
    desc: '',
    album: '',
    lyrics: '',
    image: null,
    audio: null
  })
  
  // Playlist form fields
  const [playlistForm, setPlaylistForm] = useState({
    name: '',
    desc: '',
    bgColour: '#1DB954',
    image: null
  })

  useEffect(() => {
    const checkAdminStatus = async () => {
      const token = localStorage.getItem('token')
      
      if (!token) {
        navigate('/login?redirect=/admin')
        return
      }

      try {
        const res = await fetch(`${API_URL}/api/auth/me`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        const data = await res.json()
        
        if (res.status === 401) {
          localStorage.removeItem('token')
          navigate('/login?redirect=/admin')
          return
        }
        
        if (data.success && data.user.isAdmin) {
          setIsAdmin(true)
          fetchSongs()
          fetchPlaylists()
        } else {
          navigate('/')
        }
      } catch (error) {
        console.error('Error checking admin status:', error)
        navigate('/')
      } finally {
        setLoading(false)
      }
    }

    checkAdminStatus()
  }, [navigate])

  const fetchSongs = async () => {
    const token = localStorage.getItem('token')
    if (!token) return

    try {
      setSongsLoading(true)
      const res = await fetch(`${API_URL}/api/admin/songs`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      const data = await res.json()
      if (data.success) {
        setSongs(data.songs || [])
      }
    } catch (error) {
      console.error('Error fetching songs:', error)
    } finally {
      setSongsLoading(false)
    }
  }

  const fetchPlaylists = async () => {
    const token = localStorage.getItem('token')
    if (!token) return

    try {
      setPlaylistsLoading(true)
      const res = await fetch(`${API_URL}/api/admin/playlists`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      const data = await res.json()
      if (data.success) {
        setPlaylists(data.playlists || [])
      }
    } catch (error) {
      console.error('Error fetching playlists:', error)
    } finally {
      setPlaylistsLoading(false)
    }
  }

  const handleDeleteSong = async (songId) => {
    if (!window.confirm('Are you sure you want to delete this song?')) return

    const token = localStorage.getItem('token')
    if (!token) {
      alert('Please log in to delete songs')
      return
    }

    // Ensure songId is a string
    const id = songId?.toString() || songId
    if (!id) {
      alert('Invalid song ID')
      return
    }

    try {
      console.log('Deleting song with ID:', id)
      const res = await fetch(`${API_URL}/api/admin/songs/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let data
      try {
        data = await res.json()
      } catch (jsonError) {
        const text = await res.text()
        console.error('Failed to parse JSON response:', text)
        alert(`Server error: ${res.status} ${res.statusText}`)
        return
      }
      
      console.log('Delete response status:', res.status, 'Data:', data)
      
      if (res.ok && data.success) {
        // Remove from local state
        setSongs(songs.filter(s => {
          const songIdStr = s._id?.toString() || s._id
          return songIdStr !== id
        }))
        alert('Song deleted successfully')
        // Refresh the list to ensure consistency
        setTimeout(() => fetchSongs(), 500)
      } else {
        alert(data.message || `Failed to delete song (Status: ${res.status})`)
      }
    } catch (error) {
      console.error('Error deleting song:', error)
      alert(`Failed to delete song: ${error.message || 'Network error'}`)
    }
  }

  const handleDeletePlaylist = async (playlistId) => {
    if (!window.confirm('Are you sure you want to delete this playlist? All songs in this playlist will also be deleted.')) return

    const token = localStorage.getItem('token')
    if (!token) return

    try {
      const res = await fetch(`${API_URL}/api/admin/playlists/${playlistId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      const data = await res.json()
      if (data.success) {
        setPlaylists(playlists.filter(p => p._id !== playlistId))
        fetchSongs() // Refresh songs as some may have been deleted
        alert('Playlist deleted successfully')
      } else {
        alert(data.message || 'Failed to delete playlist')
      }
    } catch (error) {
      console.error('Error deleting playlist:', error)
      alert('Failed to delete playlist')
    }
  }

  const handleAddSong = async (e) => {
    e.preventDefault()
    
    if (!songForm.name || !songForm.desc || !songForm.album || !songForm.image || !songForm.audio) {
      alert('Please fill in all fields and select both image and audio files')
      return
    }

    const token = localStorage.getItem('token')
    if (!token) return

    try {
      const formData = new FormData()
      formData.append('name', songForm.name)
      formData.append('desc', songForm.desc)
      formData.append('album', songForm.album)
      formData.append('lyrics', songForm.lyrics || '')
      formData.append('image', songForm.image)
      formData.append('audio', songForm.audio)

      const res = await fetch(`${API_URL}/api/admin/songs/add`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      })
      
      const data = await res.json()
      if (data.success) {
        alert('Song added successfully!')
        setSongForm({ name: '', desc: '', album: '', lyrics: '', image: null, audio: null })
        setShowAddSongForm(false)
        fetchSongs()
      } else {
        alert(data.message || 'Failed to add song')
      }
    } catch (error) {
      console.error('Error adding song:', error)
      alert('Failed to add song')
    }
  }

  const handleAddPlaylist = async (e) => {
    e.preventDefault()
    
    if (!playlistForm.name || !playlistForm.desc || !playlistForm.image) {
      alert('Please fill in all fields and select an image file')
      return
    }

    const token = localStorage.getItem('token')
    if (!token) return

    try {
      const formData = new FormData()
      formData.append('name', playlistForm.name)
      formData.append('desc', playlistForm.desc)
      formData.append('bgColour', playlistForm.bgColour)
      formData.append('image', playlistForm.image)

      const res = await fetch(`${API_URL}/api/admin/playlists/add`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      })
      
      const data = await res.json()
      if (data.success) {
        alert('Playlist added successfully!')
        setPlaylistForm({ name: '', desc: '', bgColour: '#1DB954', image: null })
        setShowAddPlaylistForm(false)
        fetchPlaylists()
      } else {
        alert(data.message || 'Failed to add playlist')
      }
    } catch (error) {
      console.error('Error adding playlist:', error)
      alert('Failed to add playlist')
    }
  }

  if (loading) {
    return (
      <>
        <Navbar />
        <div className='flex items-center justify-center min-h-[60vh]'>
          <div className='text-center'>
            <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-green-500 mx-auto mb-4'></div>
            <p className='text-white/60'>Loading admin panel...</p>
          </div>
        </div>
      </>
    )
  }

  if (!isAdmin) {
    return null
  }

  return (
    <>
      <Navbar />
      
      <div className='mt-8 px-4'>
        <div className='mb-8'>
          <h1 className='text-4xl font-bold text-white mb-2'>Admin Panel</h1>
          <p className='text-white/60'>Manage songs and playlists</p>
        </div>

        {/* Tabs */}
        <div className='flex gap-4 mb-6 border-b border-white/10'>
          <button
            onClick={() => setActiveTab('songs')}
            className={`pb-3 px-4 font-semibold transition-colors ${
              activeTab === 'songs' 
                ? 'text-green-500 border-b-2 border-green-500' 
                : 'text-white/60 hover:text-white'
            }`}
          >
            Songs ({songs.length})
          </button>
          <button
            onClick={() => setActiveTab('playlists')}
            className={`pb-3 px-4 font-semibold transition-colors ${
              activeTab === 'playlists' 
                ? 'text-green-500 border-b-2 border-green-500' 
                : 'text-white/60 hover:text-white'
            }`}
          >
            Playlists ({playlists.length})
          </button>
        </div>

        {/* Songs Tab */}
        {activeTab === 'songs' && (
          <div>
            <div className='flex justify-between items-center mb-6'>
              <h2 className='text-2xl font-bold text-white'>All Songs</h2>
              <button
                onClick={() => setShowAddSongForm(!showAddSongForm)}
                className='px-6 py-2 rounded-full bg-green-500 text-black font-semibold hover:bg-green-400'
              >
                {showAddSongForm ? 'Cancel' : '+ Add Song'}
              </button>
            </div>

            {/* Add Song Form */}
            {showAddSongForm && (
              <div className='mb-8 p-6 bg-[#0f1418] rounded-xl border border-white/10'>
                <h3 className='text-xl font-bold text-white mb-4'>Add New Song</h3>
                <form onSubmit={handleAddSong} className='space-y-4'>
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <div>
                      <label className='block text-white/80 text-sm mb-2'>Song Name *</label>
                      <input
                        type='text'
                        value={songForm.name}
                        onChange={(e) => setSongForm({...songForm, name: e.target.value})}
                        className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                        required
                      />
                    </div>
                    <div>
                      <label className='block text-white/80 text-sm mb-2'>Album *</label>
                      <input
                        type='text'
                        value={songForm.album}
                        onChange={(e) => setSongForm({...songForm, album: e.target.value})}
                        className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className='block text-white/80 text-sm mb-2'>Description *</label>
                    <textarea
                      value={songForm.desc}
                      onChange={(e) => setSongForm({...songForm, desc: e.target.value})}
                      className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                      rows='3'
                      required
                    />
                  </div>
                  <div>
                    <label className='block text-white/80 text-sm mb-2'>Lyrics (Optional)</label>
                    <textarea
                      value={songForm.lyrics}
                      onChange={(e) => setSongForm({...songForm, lyrics: e.target.value})}
                      className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                      rows='5'
                    />
                  </div>
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <div>
                      <label className='block text-white/80 text-sm mb-2'>Image File *</label>
                      <input
                        type='file'
                        accept='image/*'
                        onChange={(e) => setSongForm({...songForm, image: e.target.files[0]})}
                        className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                        required
                      />
                    </div>
                    <div>
                      <label className='block text-white/80 text-sm mb-2'>Audio File *</label>
                      <input
                        type='file'
                        accept='audio/*'
                        onChange={(e) => setSongForm({...songForm, audio: e.target.files[0]})}
                        className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                        required
                      />
                    </div>
                  </div>
                  <button
                    type='submit'
                    className='w-full px-6 py-3 rounded-xl bg-green-500 text-black font-semibold hover:bg-green-400'
                  >
                    Add Song
                  </button>
                </form>
              </div>
            )}

            {/* Songs List */}
            {songsLoading ? (
              <div className='text-center py-12'>
                <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-green-500 mx-auto mb-4'></div>
                <p className='text-white/60'>Loading songs...</p>
              </div>
            ) : songs.length === 0 ? (
              <div className='text-center py-12'>
                <p className='text-white/60'>No songs found</p>
              </div>
            ) : (
              <div className='space-y-4'>
                {songs.map((song) => (
                  <div
                    key={song._id}
                    className='flex items-center gap-4 p-4 bg-[#0f1418] rounded-xl border border-white/10 hover:border-white/20 transition-colors'
                  >
                    <img src={song.image} alt={song.name} className='w-16 h-16 rounded-lg object-cover' />
                    <div className='flex-1'>
                      <h3 className='text-white font-semibold'>{song.name}</h3>
                      <p className='text-white/60 text-sm'>{song.album}</p>
                      <p className='text-white/40 text-xs mt-1'>{song.desc}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteSong(song._id)}
                      className='px-4 py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors'
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Playlists Tab */}
        {activeTab === 'playlists' && (
          <div>
            <div className='flex justify-between items-center mb-6'>
              <h2 className='text-2xl font-bold text-white'>All Playlists</h2>
              <button
                onClick={() => setShowAddPlaylistForm(!showAddPlaylistForm)}
                className='px-6 py-2 rounded-full bg-green-500 text-black font-semibold hover:bg-green-400'
              >
                {showAddPlaylistForm ? 'Cancel' : '+ Add Playlist'}
              </button>
            </div>

            {/* Add Playlist Form */}
            {showAddPlaylistForm && (
              <div className='mb-8 p-6 bg-[#0f1418] rounded-xl border border-white/10'>
                <h3 className='text-xl font-bold text-white mb-4'>Add New Playlist</h3>
                <form onSubmit={handleAddPlaylist} className='space-y-4'>
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                    <div>
                      <label className='block text-white/80 text-sm mb-2'>Playlist Name *</label>
                      <input
                        type='text'
                        value={playlistForm.name}
                        onChange={(e) => setPlaylistForm({...playlistForm, name: e.target.value})}
                        className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                        required
                      />
                    </div>
                    <div>
                      <label className='block text-white/80 text-sm mb-2'>Background Color *</label>
                      <div className='flex gap-2'>
                        <input
                          type='color'
                          value={playlistForm.bgColour}
                          onChange={(e) => setPlaylistForm({...playlistForm, bgColour: e.target.value})}
                          className='w-16 h-10 rounded-lg cursor-pointer'
                        />
                        <input
                          type='text'
                          value={playlistForm.bgColour}
                          onChange={(e) => setPlaylistForm({...playlistForm, bgColour: e.target.value})}
                          className='flex-1 bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                          required
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className='block text-white/80 text-sm mb-2'>Description *</label>
                    <textarea
                      value={playlistForm.desc}
                      onChange={(e) => setPlaylistForm({...playlistForm, desc: e.target.value})}
                      className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                      rows='3'
                      required
                    />
                  </div>
                  <div>
                    <label className='block text-white/80 text-sm mb-2'>Image File *</label>
                    <input
                      type='file'
                      accept='image/*'
                      onChange={(e) => setPlaylistForm({...playlistForm, image: e.target.files[0]})}
                      className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                      required
                    />
                  </div>
                  <button
                    type='submit'
                    className='w-full px-6 py-3 rounded-xl bg-green-500 text-black font-semibold hover:bg-green-400'
                  >
                    Add Playlist
                  </button>
                </form>
              </div>
            )}

            {/* Playlists List */}
            {playlistsLoading ? (
              <div className='text-center py-12'>
                <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-green-500 mx-auto mb-4'></div>
                <p className='text-white/60'>Loading playlists...</p>
              </div>
            ) : playlists.length === 0 ? (
              <div className='text-center py-12'>
                <p className='text-white/60'>No playlists found</p>
              </div>
            ) : (
              <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'>
                {playlists.map((playlist) => (
                  <div
                    key={playlist._id}
                    className='p-4 bg-[#0f1418] rounded-xl border border-white/10 hover:border-white/20 transition-colors'
                  >
                    <img src={playlist.image} alt={playlist.name} className='w-full h-48 rounded-lg object-cover mb-4' />
                    <h3 className='text-white font-semibold mb-1'>{playlist.name}</h3>
                    <p className='text-white/60 text-sm mb-4'>{playlist.desc}</p>
                    <button
                      onClick={() => handleDeletePlaylist(playlist._id)}
                      className='w-full px-4 py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors'
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}

export default DisplayAdmin

