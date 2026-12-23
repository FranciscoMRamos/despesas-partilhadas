import type { ConfigContext, ExpoConfig } from 'expo/config';

// Na publicação Web (GitHub Pages) a app vive em /despesas-partilhadas
const baseUrl = process.env.EXPO_BASE_URL || undefined;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Despesas Partilhadas',
  slug: 'despesas-partilhadas',
  owner: 'franciscomramos',
  version: '1.1.0',
  // Atualizações automáticas (EAS Update): só chegam a apps com a mesma "version".
  // Subir a "version" (e gerar um .apk novo) sempre que mudar algo nativo.
  runtimeVersion: { policy: 'appVersion' },
  updates: { url: 'https://u.expo.dev/59731075-f3c8-48e5-ab62-ff738d642064' },
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'despesas',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'pt.franciscoramos.despesas',
    supportsTablet: true,
    icon: './assets/expo.icon',
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: 'pt.franciscoramos.despesas',
    adaptiveIcon: {
      backgroundColor: '#3F5BD8',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
    name: 'Despesas Partilhadas',
    shortName: 'Despesas',
    lang: 'pt-PT',
    themeColor: '#3F5BD8',
    backgroundColor: '#F5F6F8',
  },
  plugins: [
    'expo-router',
    'expo-localization',
    ['expo-splash-screen', { backgroundColor: '#3F5BD8', image: './assets/images/splash-icon.png', imageWidth: 76 }],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
    ...(baseUrl ? { baseUrl } : {}),
  },
  extra: {
    ...(config.extra ?? {}),
    eas: { projectId: '59731075-f3c8-48e5-ab62-ff738d642064' },
  },
});
