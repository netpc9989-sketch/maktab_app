import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const variablesPath = 'android/variables.gradle';
if (!existsSync(variablesPath)) {
  throw new Error('Android project is missing. Run `npx cap add android` first.');
}
let variables = await readFile(variablesPath, 'utf8');
const required = {
  minSdkVersion: 24,
  compileSdkVersion: 36,
  targetSdkVersion: 36,
};
for (const [key, value] of Object.entries(required)) {
  const expression = new RegExp(`(^\\s*${key}\\s*=\\s*)\\d+`, 'm');
  if (!expression.test(variables)) {
    throw new Error(`Could not locate ${key} in android/variables.gradle`);
  }
  variables = variables.replace(expression, `$1${value}`);
}
await writeFile(variablesPath, variables);

const gradlePropertiesPath = 'android/gradle.properties';
let properties = existsSync(gradlePropertiesPath)
  ? await readFile(gradlePropertiesPath, 'utf8')
  : '';
const requiredProperties = [
  'android.useAndroidX=true',
  'android.nonTransitiveRClass=true',
  'org.gradle.jvmargs=-Xmx3g -Dfile.encoding=UTF-8',
  'org.gradle.parallel=true',
  'org.gradle.caching=true',
];
for (const property of requiredProperties) {
  const key = property.split('=')[0];
  const expression = new RegExp(`^${key.replaceAll('.', '\\.')}=.*$`, 'm');
  properties = expression.test(properties)
    ? properties.replace(expression, property)
    : `${properties.trimEnd()}\n${property}\n`;
}
await writeFile(gradlePropertiesPath, properties);
console.log('Android compatibility settings applied: minSdk 24, compileSdk 36, targetSdk 36.');
