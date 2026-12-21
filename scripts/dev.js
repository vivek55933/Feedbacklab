const { spawn } = require('child_process');

console.log('Starting FeedbackLab Development Servers...\n');

const isWindows = process.platform === 'win32';

function startWorkspace(workspace) {
  if (isWindows) {
    return spawn('cmd.exe', ['/c', 'npm', '--workspace=' + workspace, 'run', 'dev'], {
      stdio: ['ignore', 'inherit', 'inherit'],
    });
  }
  return spawn('npm', ['--workspace=' + workspace, 'run', 'dev'], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
}

const api = startWorkspace('@feedbacklab/api');
const dashboard = startWorkspace('@feedbacklab/dashboard');

const shutdown = () => {
  console.log('\nShutting down dev servers...');
  if (isWindows) {
    if (api.pid) spawn('taskkill', ['/pid', api.pid.toString(), '/f', '/t']);
    if (dashboard.pid) spawn('taskkill', ['/pid', dashboard.pid.toString(), '/f', '/t']);
  } else {
    api.kill();
    dashboard.kill();
  }
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
