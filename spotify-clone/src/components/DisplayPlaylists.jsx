import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_URL } from '../config/api';
import Navbar from './Navbar';
import AlbumItem from './AlbumItem';

// Helper function to count valid songs in a playlist (filters out null/invalid entries)
const getValidSongCount = (songs) => {
  if (!songs || !Array.isArray(songs)) return 0;
  
  // Filter out invalid/null songs
  const validSongs = songs.filter(item => {
    if (!item || !item.songId) return false;
    const song = item.songId;
    if (song === null || song === undefined) return false;
    if (typeof song === 'object' && !song._id && !song.id && !song.name) {
      return false;
    }
    return true;
  });
  
  // Deduplicate by songId
  const uniqueSongs = validSongs.filter((item, index, self) => {
    const song = item.songId;
    const songId = song?._id?.toString() || song?.id?.toString() || song?.toString();
    if (!songId) return false;
    const firstIndex = self.findIndex(s => {
      const sSong = s.songId;
      const sId = sSong?._id?.toString() || sSong?.id?.toString() || sSong?.toString();
      return sId && sId === songId;
    });
    return firstIndex === index;
  });
  
  return uniqueSongs.length;
};

const DisplayPlaylists = () => {
  const navigate = useNavigate();
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    desc: '',
    bgColour: '#1DB954',
    isPublic: false,
    image: null
  });

  useEffect(() => {
    fetchPlaylists();
  }, []);

  const fetchPlaylists = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/playlist/my-playlists`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (data.success) {
        setPlaylists(data.playlists || []);
      }
    } catch (error) {
      console.error('Error fetching playlists:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePlaylist = async (e) => {
    e.preventDefault();
    
    // Validate form data
    if (!formData.name?.trim()) {
      alert('Please enter a playlist name');
      return;
    }
    
    if (!formData.desc?.trim()) {
      alert('Please enter a description');
      return;
    }
    
    if (!formData.image) {
      alert('Please select an image file');
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      alert('Please log in to create a playlist');
      navigate('/login');
      return;
    }

    try {
      const data = new FormData();
      data.append('name', formData.name.trim());
      data.append('desc', formData.desc.trim());
      data.append('bgColour', formData.bgColour || '#1DB954');
      data.append('isPublic', formData.isPublic ? 'true' : 'false');
      data.append('image', formData.image);

      console.log('Creating playlist:', { 
        name: formData.name, 
        desc: formData.desc,
        hasImage: !!formData.image,
        imageName: formData.image?.name,
        imageSize: formData.image?.size
      });

      const res = await fetch(`${API_URL}/api/playlist/create`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
          // Don't set Content-Type header - browser will set it with boundary for FormData
        },
        body: data
      });

      console.log('Response status:', res.status);

      let result;
      try {
        const responseText = await res.text();
        console.log('Response text:', responseText);
        result = JSON.parse(responseText);
        console.log('Response data:', result);
      } catch (jsonError) {
        console.error('Failed to parse JSON:', jsonError);
        alert(`Server error: ${res.status} ${res.statusText}. Please check the console for details.`);
        return;
      }

      if (res.ok && result.success) {
        alert('Playlist created successfully!');
        setShowCreateForm(false);
        setFormData({ name: '', desc: '', bgColour: '#1DB954', isPublic: false, image: null });
        fetchPlaylists();
        // Navigate to the new playlist
        if (result.playlist?._id) {
          navigate(`/playlist/${result.playlist._id}`);
        }
      } else {
        alert(result.message || `Failed to create playlist (Status: ${res.status})`);
      }
    } catch (error) {
      console.error('Error creating playlist:', error);
      alert(`Failed to create playlist: ${error.message || 'Network error'}`);
    }
  };

  if (loading) {
    return (
      <>
        <Navbar />
        <div className='flex items-center justify-center min-h-[60vh]'>
          <div className='text-center'>
            <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-green-500 mx-auto mb-4'></div>
            <p className='text-white/60'>Loading playlists...</p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className='mt-8 px-4'>
        <div className='flex justify-between items-center mb-6'>
          <div>
            <h1 className='text-4xl font-bold text-white mb-2'>My Playlists</h1>
            <p className='text-white/60'>Create and manage collaborative playlists</p>
          </div>
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            className='px-6 py-3 rounded-full bg-green-500 text-black font-semibold hover:bg-green-400'
          >
            {showCreateForm ? 'Cancel' : '+ Create Playlist'}
          </button>
        </div>

        {/* Create Playlist Form */}
        {showCreateForm && (
          <div className='mb-8 p-6 bg-[#0f1418] rounded-xl border border-white/10'>
            <h2 className='text-2xl font-bold text-white mb-4'>Create New Playlist</h2>
            <form onSubmit={handleCreatePlaylist} className='space-y-4'>
              <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                <div>
                  <label className='block text-white/80 text-sm mb-2'>Playlist Name *</label>
                  <input
                    type='text'
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                    required
                  />
                </div>
                <div>
                  <label className='block text-white/80 text-sm mb-2'>Background Color *</label>
                  <div className='flex gap-2'>
                    <input
                      type='color'
                      value={formData.bgColour}
                      onChange={(e) => setFormData({...formData, bgColour: e.target.value})}
                      className='w-16 h-10 rounded-lg cursor-pointer'
                    />
                    <input
                      type='text'
                      value={formData.bgColour}
                      onChange={(e) => setFormData({...formData, bgColour: e.target.value})}
                      className='flex-1 bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                      required
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className='block text-white/80 text-sm mb-2'>Description *</label>
                <textarea
                  value={formData.desc}
                  onChange={(e) => setFormData({...formData, desc: e.target.value})}
                  className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                  rows='3'
                  required
                />
              </div>
              <div className='flex items-center gap-2'>
                <input
                  type='checkbox'
                  id='isPublic'
                  checked={formData.isPublic}
                  onChange={(e) => setFormData({...formData, isPublic: e.target.checked})}
                  className='w-4 h-4'
                />
                <label htmlFor='isPublic' className='text-white/80 text-sm'>Make playlist public</label>
              </div>
              <div>
                <label className='block text-white/80 text-sm mb-2'>Cover Image *</label>
                <input
                  type='file'
                  accept='image/*'
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setFormData({...formData, image: file});
                    }
                  }}
                  className='w-full bg-[#121921] border border-white/10 rounded-xl px-4 py-2 outline-none text-white'
                  required
                />
                {formData.image && (
                  <p className='text-green-400 text-xs mt-1'>Selected: {formData.image.name}</p>
                )}
              </div>
              <button
                type='submit'
                className='w-full px-6 py-3 rounded-xl bg-green-500 text-black font-semibold hover:bg-green-400'
              >
                Create Playlist
              </button>
            </form>
          </div>
        )}

        {/* Playlists Grid */}
        {playlists.length === 0 ? (
          <div className='text-center py-20'>
            <div className='text-6xl mb-4'>🎵</div>
            <h2 className='text-3xl font-bold text-white mb-2'>No playlists yet</h2>
            <p className='text-white/60 mb-6'>Create your first collaborative playlist!</p>
            <button
              onClick={() => setShowCreateForm(true)}
              className='px-6 py-3 rounded-full bg-green-500 text-black font-semibold hover:bg-green-400'
            >
              Create Playlist
            </button>
          </div>
        ) : (
          <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'>
            {playlists.map((playlist) => (
              <div
                key={playlist._id}
                onClick={() => navigate(`/playlist/${playlist._id}`)}
                className='cursor-pointer group'
              >
                <AlbumItem
                  name={playlist.name}
                  desc={playlist.desc}
                  id={playlist._id}
                  image={playlist.image}
                />
                <div className='mt-2 text-center'>
                  <p className='text-white/60 text-xs'>
                    {getValidSongCount(playlist.songs)} songs
                    {playlist.collaborators?.length > 0 && (
                      <span className='text-green-400'> • {playlist.collaborators.length} collaborator{playlist.collaborators.length > 1 ? 's' : ''}</span>
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default DisplayPlaylists;

