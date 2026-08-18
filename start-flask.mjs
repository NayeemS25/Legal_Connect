import { spawn } from 'child_process';
import path from 'path';

console.log('\ud83d\ude80 Starting Flask API server...\n');

// Allow overriding the Flask port via FLASK_PORT environment variable
const FLASK_PORT = process.env.FLASK_PORT || process.env.PORT || '5001';

console.log(`Using FLASK_PORT=${FLASK_PORT}`);

const flaskProcess = spawn('python', ['flask_api_prod.py', FLASK_PORT], {
  cwd: path.join(process.cwd(), 'model'),
  stdio: 'inherit',
  env: Object.assign({}, process.env, { FLASK_PORT })
});

flaskProcess.on('error', (error) => {
  console.error('\u274c Failed to start Flask API:', error.message);
  console.log('\n\ud83d\udca1 Make sure Python 3 is installed and flask-cors is available');
  console.log('   Run: pip3 install flask flask-cors joblib numpy scikit-learn\n');
});

flaskProcess.on('close', (code) => {
  if (code !== 0) {
    console.log(`\n\u26a0\ufe0f  Flask API process exited with code ${code}`);
  }
});

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n\ud83d\uded1 Stopping Flask API...');
  flaskProcess.kill();
  process.exit(0);
});

process.on('SIGTERM', () => {
  flaskProcess.kill();
  process.exit(0);
});
