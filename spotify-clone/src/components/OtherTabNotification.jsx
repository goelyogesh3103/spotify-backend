import React from 'react';
import { useSocket } from '../hooks/useSocket';

const OtherTabNotification = () => {
  const { otherTabPlaying } = useSocket();

  if (!otherTabPlaying) {
    return null;
  }

  return (
    <div className='fixed top-20 right-4 z-50'>
      <div className='bg-blue-500/90 backdrop-blur-sm text-white px-4 py-3 rounded-lg shadow-lg border border-blue-400/30 flex items-center gap-3 min-w-[300px] max-w-[400px]'>
        <div className='flex-shrink-0'>
          <span className='relative flex h-3 w-3'>
            <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75'></span>
            <span className='relative inline-flex rounded-full h-3 w-3 bg-white'></span>
          </span>
        </div>
        <div className='flex-1 min-w-0'>
          <p className='text-sm font-semibold'>Playing in another tab</p>
          <p className='text-xs text-white/80 truncate'>{otherTabPlaying.songName}</p>
        </div>
      </div>
    </div>
  );
};

export default OtherTabNotification;

