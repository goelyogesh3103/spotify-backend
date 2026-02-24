import React, { useEffect, useState } from 'react';
import { useSocket } from '../hooks/useSocket';

const ActiveUsersPanel = () => {
  const { activeUsers, isConnected } = useSocket();
  const [isExpanded, setIsExpanded] = useState(false);
  const token = localStorage.getItem('token');

  // Don't show if user is not logged in
  if (!token) {
    return null;
  }

  return (
    <div className='fixed bottom-24 right-4 z-50'>
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`${
          activeUsers.length > 0 
            ? 'bg-green-500 text-black' 
            : 'bg-white/10 text-white/60 hover:bg-white/20'
        } font-semibold px-4 py-2 rounded-full shadow-lg transition-colors flex items-center gap-2`}
        title='See who is currently playing music'
      >
        {activeUsers.length > 0 ? (
          <>
            <span className='relative flex h-3 w-3'>
              <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75'></span>
              <span className='relative inline-flex rounded-full h-3 w-3 bg-white'></span>
            </span>
            {activeUsers.length} {activeUsers.length === 1 ? 'user' : 'users'} playing
          </>
        ) : (
          <>
            <span className='relative flex h-3 w-3'>
              <span className='relative inline-flex rounded-full h-3 w-3 bg-white/40'></span>
            </span>
            Live Activity
          </>
        )}
      </button>

      {isExpanded && (
        <div className='mt-2 bg-[#0f1418] border border-white/10 rounded-xl shadow-xl p-4 min-w-[300px] max-w-[400px]'>
          <div className='flex items-center justify-between mb-3'>
            <h3 className='text-white font-semibold flex items-center gap-2'>
              <span className='relative flex h-2 w-2'>
                {isConnected ? (
                  <>
                    <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75'></span>
                    <span className='relative inline-flex rounded-full h-2 w-2 bg-green-400'></span>
                  </>
                ) : (
                  <span className='relative inline-flex rounded-full h-2 w-2 bg-white/40'></span>
                )}
              </span>
              Live Activity
            </h3>
            <button
              onClick={() => setIsExpanded(false)}
              className='text-white/60 hover:text-white text-sm'
            >
              ✕
            </button>
          </div>
          
          {!isConnected && (
            <div className='text-white/60 text-sm mb-3 p-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg'>
              Connecting to live updates...
            </div>
          )}

          {activeUsers.length === 0 ? (
            <div className='text-center py-8'>
              <p className='text-white/60 text-sm'>No other users playing music right now</p>
              <p className='text-white/40 text-xs mt-2'>When others play songs, they'll appear here</p>
            </div>
          ) : (
            <div className='space-y-2 max-h-[400px] overflow-y-auto'>
              {activeUsers.map((user) => (
                <div
                  key={user.userId}
                  className='flex items-center gap-3 p-2 bg-[#121921] rounded-lg border border-white/5 hover:border-white/10 transition-colors'
                >
                  <div className='w-8 h-8 rounded-full bg-green-500 flex items-center justify-center text-black font-bold text-sm'>
                    {user.userName.charAt(0).toUpperCase()}
                  </div>
                  <div className='flex-1 min-w-0'>
                    <p className='text-white text-sm font-medium truncate'>{user.userName}</p>
                    <p className='text-white/60 text-xs truncate'>{user.songName}</p>
                  </div>
                  <div className='flex items-center gap-1 text-green-400'>
                    <span className='relative flex h-2 w-2'>
                      <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75'></span>
                      <span className='relative inline-flex rounded-full h-2 w-2 bg-green-400'></span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ActiveUsersPanel;

