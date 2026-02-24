import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from '../config/api';

export const useSocket = () => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState([]);
  const [otherTabPlaying, setOtherTabPlaying] = useState(null); // { songId, songName }
  const tokenRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    tokenRef.current = token;

    if (!token) {
      return;
    }

    // Create socket connection
    const socketInstance = io(API_URL.replace('/api', ''), {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    socketInstance.on('connect', () => {
      console.log('Socket connected');
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
    });

    // Handle active users list
    socketInstance.on('active:users', (users) => {
      setActiveUsers(users || []);
    });

    // Handle user started playing
    socketInstance.on('user:playing', (data) => {
      setActiveUsers(prev => {
        const filtered = prev.filter(u => u.userId !== data.userId);
        return [...filtered, data];
      });
    });

    // Handle user stopped playing
    socketInstance.on('user:stopped', (data) => {
      setActiveUsers(prev => prev.filter(u => u.userId !== data.userId));
    });

    // Handle song playing in another tab (same user)
    socketInstance.on('tab:playing', (data) => {
      setOtherTabPlaying({
        songId: data.songId,
        songName: data.songName
      });
    });

    // Handle song stopped in another tab
    socketInstance.on('tab:stopped', () => {
      setOtherTabPlaying(null);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  return { socket, isConnected, activeUsers, otherTabPlaying };
};

