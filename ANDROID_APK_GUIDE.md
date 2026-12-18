# ERGA-SE: Workout — Guia de Empacotamento Android (.APK)

O projeto já inclui `capacitor.config.json` (`appId: com.ergase.workout`, `webDir: dist`) e o workflow automático **`.github/workflows/build-apk.yml`** para compilar o `.APK` na nuvem via GitHub Actions.

O `google-services.json` do app Android fica na raiz do projeto. Antes de compilar, o script `scripts/configure-android-firebase.mjs` valida projeto Firebase, pacote Android e Web Client ID, copia o arquivo para `android/app/google-services.json` e configura o plugin Gradle do Google Services.

## Opção 1: Compilar e Baixar `.APK` pelo GitHub Actions (Recomendado)

1. Conecte e envie este projeto ao seu GitHub usando o botão **GitHub** no AI Studio.
2. No seu repositório do GitHub, abra a aba **Actions**.
3. Selecione o workflow **Build Android APK (ERGA-SE Workout)** (ele roda automaticamente no push para `main`/`master`, ou clique em **Run workflow**).
4. Ao finalizar, abra a execução concluída, role até **Artifacts** e clique em **`ERGA-SE-Workout-APK`** para baixar o arquivo `ERGA-SE-Workout.apk`.

## Opção 2: Compilar localmente no PC (Capacitor + Android Studio)

```bash
npm install
npm run build
npm install @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
npx cap add android
node scripts/configure-android-firebase.mjs
npx cap sync android
cd android && ./gradlew assembleDebug
```

O APK será gerado em `android/app/build/outputs/apk/debug/app-debug.apk`.
