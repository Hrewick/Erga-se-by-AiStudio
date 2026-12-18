import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const androidAppDir = path.join(androidDir, 'app');

if (!fs.existsSync(androidAppDir)) {
  console.error('❌ Pasta android/app não encontrada. Execute "npx cap add android" antes.');
  process.exit(1);
}

const candidateSources = [
  path.join(rootDir, 'google-services.json'),
  path.join(rootDir, 'public/assets/aistudio/google-services_d33c833b.json')
];

const sourcePath = candidateSources.find((p) => fs.existsSync(p));
if (!sourcePath) {
  console.error('❌ Arquivo google-services.json não encontrado na raiz do projeto.');
  process.exit(1);
}

const rawJson = fs.readFileSync(sourcePath, 'utf8');
const parsed = JSON.parse(rawJson);
const hasPackage =
  Array.isArray(parsed.client) &&
  parsed.client.some((c) => c?.client_info?.android_client_info?.package_name === 'com.ergase.workout');

if (!hasPackage) {
  console.error('❌ google-services.json não contém o pacote com.ergase.workout.');
  process.exit(1);
}

const targetGoogleServicesPath = path.join(androidAppDir, 'google-services.json');
fs.copyFileSync(sourcePath, targetGoogleServicesPath);
console.log(`✅ google-services.json copiado para ${path.relative(rootDir, targetGoogleServicesPath)}`);

const rootGradlePath = path.join(androidDir, 'build.gradle');
if (fs.existsSync(rootGradlePath)) {
  let rootGradle = fs.readFileSync(rootGradlePath, 'utf8');
  if (!rootGradle.includes('com.google.gms:google-services')) {
    const depPattern = /(dependencies\s*\{[\s\S]*?)(^\s*\})/m;
    if (depPattern.test(rootGradle)) {
      rootGradle = rootGradle.replace(
        depPattern,
        `$1        classpath 'com.google.gms:google-services:4.4.2'\n$2`
      );
      fs.writeFileSync(rootGradlePath, rootGradle, 'utf8');
      console.log('✅ Classpath com.google.gms:google-services:4.4.2 adicionado em android/build.gradle');
    } else {
      console.warn('⚠️ Bloco dependencies não localizado em android/build.gradle; verifique manualmente.');
    }
  } else {
    console.log('ℹ️ android/build.gradle já possui com.google.gms:google-services');
  }
}

const appGradlePath = path.join(androidAppDir, 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let appGradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!appGradle.includes('com.google.gms.google-services')) {
    appGradle = `${appGradle.trimEnd()}\n\napply plugin: 'com.google.gms.google-services'\n`;
    fs.writeFileSync(appGradlePath, appGradle, 'utf8');
    console.log('✅ Plugin com.google.gms.google-services adicionado em android/app/build.gradle');
  } else {
    console.log('ℹ️ android/app/build.gradle já aplica com.google.gms.google-services quando google-services.json existe');
  }
}
