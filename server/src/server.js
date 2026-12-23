import http from 'http';
import app from './app.js';
import { env, validateEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { initSocket } from './config/socket.js';
import { startEscalationScanner } from './services/escalationService.js';

validateEnv();

const httpServer = http.createServer(app);
const io = initSocket(httpServer);
app.set('io', io);

async function start() {
  try {
    await connectDB();
    startEscalationScanner(5000);
    httpServer.listen(env.port, () => {
      console.log(
        `[SERVER] LifeLink backend running on http://localhost:${env.port} (${env.nodeEnv})`
      );
    });
  } catch (err) {
    console.error('[SERVER] Failed to start:', err.message);
    process.exit(1);
  }
}

start();
