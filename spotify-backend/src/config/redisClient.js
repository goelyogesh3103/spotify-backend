import { createClient } from 'redis';

const redisUrl = process.env.REDIS_URL;
const redisHost = process.env.REDIS_HOST || '127.0.0.1';
const redisPort = Number(process.env.REDIS_PORT || 6379);

const redisClient = createClient(
  redisUrl
    ? { 
        url: redisUrl,
        socket: {
          connectTimeout: 3000, // 3 second timeout
          reconnectStrategy: (retries) => {
            if (retries > 3) return false; // Stop reconnecting after 3 retries
            const delay = Math.min(retries * 50, 2000);
            return delay;
          },
        }
      }
    : {
        socket: {
          host: redisHost,
          port: redisPort,
          connectTimeout: 3000, // 3 second timeout
          reconnectStrategy: (retries) => {
            if (retries > 3) return false; // Stop reconnecting after 3 retries
            const delay = Math.min(retries * 50, 2000);
            return delay;
          },
        },
      }
);

redisClient.on('error', (err) => {
  // Don't crash the app if Redis fails - it's optional
  console.warn('Redis Client Error (non-critical):', err.message);
});

let redisReadyPromise = null;

export const connectRedis = async () => {
  if (redisClient.isOpen) {
    return redisClient;
  }

  if (!redisReadyPromise) {
    redisReadyPromise = redisClient
      .connect()
      .then(() => {
        console.log('Redis connected');
        return redisClient;
      })
      .catch((err) => {
        console.error('Failed to connect to Redis:', err.message);
        redisReadyPromise = null;
        throw err;
      });
  }

  return redisReadyPromise;
};

export default redisClient;


