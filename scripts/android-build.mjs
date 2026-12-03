import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`);
  }
}

run('npm', ['run', 'build']);
run('npm', ['run', 'android:init']);

const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
run(wrapper, ['assembleDebug', '--no-daemon'], path.join(root, 'android'));

console.log(
  `APK created at: ${path.join(root, 'android/app/build/outputs/apk/debug/app-debug.apk')}`,
);
