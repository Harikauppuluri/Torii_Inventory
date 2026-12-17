const mongoose = require('mongoose');

let memoryServer = null;

async function connectDB() {
  const mongoUri =
    process.env.MONGO_URI ||
    process.env.MONGODB_URI ||
    'mongodb://127.0.0.1:27017/torii_inventory';
  const useMemoryFallback = process.env.USE_IN_MEMORY_FALLBACK === 'true';

  if (mongoose.connection.readyState === 1) {
    return { mode: memoryServer ? 'memory' : 'mongodb', uri: mongoUri };
  }

  if (mongoUri === 'memory') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    return { mode: 'memory', uri };
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      maxPoolSize: 10,
      minPoolSize: 1,
    });
    return { mode: 'mongodb', uri: mongoUri };
  } catch (err) {
    if (!useMemoryFallback) {
      throw err;
    }
    console.warn(
      `[DB] Could not connect to ${mongoUri} (${err.message}). Starting embedded MongoMemoryServer fallback...`
    );
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    return { mode: 'memory-fallback', uri };
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
