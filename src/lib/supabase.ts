import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { SUPABASE_KEY, SUPABASE_URL } from './config';

const isWeb = Platform.OS === 'web';
const isServer = typeof window === 'undefined';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: isWeb ? (isServer ? undefined : window.localStorage) : AsyncStorage,
    autoRefreshToken: true,
    persistSession: !isServer,
    // na Web, os links de recuperação de palavra-passe trazem a sessão no URL
    detectSessionInUrl: isWeb,
    flowType: 'implicit',
  },
});

// Nos telemóveis, só renova a sessão com a app em primeiro plano
if (!isWeb) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
