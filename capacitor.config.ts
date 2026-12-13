import type {CapacitorConfig} from '@capacitor/cli'
// appId is permanent once the app is published on Google Play. Change it now if you want a different one.
const config: CapacitorConfig = {
  appId: 'com.edura.learning',
  appName: 'EDURA',
  webDir: 'dist',
  server: {androidScheme: 'https'},
  android: {allowMixedContent: false, webContentsDebuggingEnabled: false},
  plugins: {
    SplashScreen: {launchShowDuration: 0, backgroundColor: '#000000', androidScaleType: 'CENTER_INSIDE', showSpinner: false},
    PushNotifications: {presentationOptions: ['badge', 'sound', 'alert']},
  },
}
export default config
