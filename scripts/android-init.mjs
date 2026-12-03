import { cp, mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const nativeSourceDir = path.join(
  androidDir,
  'app/src/main/java/ir/qasrqand/maktabmanagement',
);
const temporaryDir = await mkdtemp(path.join(tmpdir(), 'maktab-android-'));
const savedNativeDir = path.join(temporaryDir, 'native');

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`);
  }
}

try {
  if (await exists(nativeSourceDir)) {
    await cp(nativeSourceDir, savedNativeDir, { recursive: true });
  }

  const isGeneratedProject = await exists(path.join(androidDir, 'build.gradle'));
  if (!isGeneratedProject) {
    await rm(androidDir, { recursive: true, force: true });
    run('npx', ['cap', 'add', 'android']);
  }

  if (!(await exists(savedNativeDir))) {
    throw new Error('Native Android print source files were not found in the project archive.');
  }

  const destination = path.join(
    androidDir,
    'app/src/main/java/ir/qasrqand/maktabmanagement',
  );
  await mkdir(destination, { recursive: true });
  await cp(savedNativeDir, destination, { recursive: true, force: true });

  run('node', ['scripts/prepare-android.mjs']);
  run('npx', ['cap', 'sync', 'android']);

  console.log('Android project is generated and the native print bridge is installed.');
} finally {
  await rm(temporaryDir, { recursive: true, force: true });
}
