const config = {
  appId: 'com.ergase.workout',
  appName: 'ERGA-SE: Workout',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#040812',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#040812',
      showSpinner: false
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#040812'
    }
  }
};

export default config;
