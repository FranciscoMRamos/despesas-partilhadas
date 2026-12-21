import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/providers/auth';
import { DataProvider } from '@/providers/data';
import { ThemeModeProvider, useTheme } from '@/providers/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeModeProvider>
        <AuthProvider>
          <DataProvider>
            <Navigator />
          </DataProvider>
        </AuthProvider>
      </ThemeModeProvider>
    </SafeAreaProvider>
  );
}

function Navigator() {
  const { session, loading, recovering } = useAuth();
  const { colors, dark } = useTheme();

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  if (loading) return <Loading />;

  const navTheme = {
    ...(dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(dark ? DarkTheme : DefaultTheme).colors,
      background: colors.bg,
      card: colors.bg,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
    },
  };

  const signedIn = !!session && !recovering;

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontWeight: '600' },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Início' }} />
          <Stack.Screen name="group/new" options={{ presentation: 'modal', title: 'Nova conta' }} />
          <Stack.Screen name="group/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="group/[id]/settle" options={{ title: 'Acertar contas' }} />
          <Stack.Screen name="group/[id]/settings" options={{ title: 'Definições da conta' }} />
          <Stack.Screen name="expense/new" options={{ presentation: 'modal', title: 'Nova despesa' }} />
          <Stack.Screen name="expense/[id]" options={{ title: 'Despesa' }} />
          <Stack.Screen name="history" options={{ title: 'Todas as despesas' }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session && recovering}>
          <Stack.Screen name="reset-password" options={{ title: 'Nova palavra-passe' }} />
        </Stack.Protected>
        <Stack.Screen name="invite/[token]" options={{ title: 'Convite' }} />
      </Stack>
    </ThemeProvider>
  );
}
