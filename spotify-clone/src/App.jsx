import React, { useContext } from 'react'
import Player from './components/Player'
import Display from './components/Display'
import MiniPlayer from './components/MiniPlayer'
import SongDetailView from './components/SongDetailView'
import ActiveUsersPanel from './components/ActiveUsersPanel'
import { PlayerContext } from './context/PlayerContext'

const App = () => {

  const {audioRef, track, isMiniPlayer} = useContext(PlayerContext);

  return (
    <div className='h-screen bg-black flex flex-col'>
      <div className='flex-1 flex overflow-hidden'>
        <Display/>
      </div>
      {!isMiniPlayer && <Player/>}
      {isMiniPlayer && <MiniPlayer/>}
      <SongDetailView />
      <ActiveUsersPanel />
    </div>
  )
}

export default App
