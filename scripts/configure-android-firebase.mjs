import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const androidAppDir = path.join(androidDir, 'app');

if (!fs.existsSync(androidAppDir)) {
  console.error('❌ Pasta android/app não encontrada. Execute "npx cap add android" antes.');
  process.exit(1);
}

const sourcePath = path.join(rootDir, 'google-services.json');
if (!fs.existsSync(sourcePath)) {
  console.error('❌ Arquivo google-services.json não encontrado na raiz do projeto.');
  process.exit(1);
}

const rawJson = fs.readFileSync(sourcePath, 'utf8');
const parsed = JSON.parse(rawJson);
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'firebase-applet-config.json'), 'utf8')
);
const androidClient = Array.isArray(parsed.client)
  ? parsed.client.find(
      (c) => c?.client_info?.android_client_info?.package_name === 'com.ergase.workout'
    )
  : undefined;
const hasWebClient = androidClient?.oauth_client?.some(
  (client) =>
    client?.client_type === 3 &&
    client.client_id === firebaseConfig.oAuthClientId
);

if (parsed.project_info?.project_id !== firebaseConfig.projectId) {
  console.error('❌ google-services.json e firebase-applet-config.json usam projetos Firebase diferentes.');
  process.exit(1);
}

if (!androidClient) {
  console.error('❌ google-services.json não contém o pacote com.ergase.workout.');
  process.exit(1);
}

if (!hasWebClient) {
  console.error('❌ O Web Client ID do google-services.json não corresponde a firebase-applet-config.json.');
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
