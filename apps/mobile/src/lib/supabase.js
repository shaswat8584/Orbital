import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const missingSupabaseVars = [
  !supabaseUrl ? 'EXPO_PUBLIC_SUPABASE_URL' : null,
  !supabaseAnonKey ? 'EXPO_PUBLIC_SUPABASE_ANON_KEY' : null,
].filter(Boolean);

export const supabaseConfigError =
  missingSupabaseVars.length > 0
    ? `Missing required configuration: ${missingSupabaseVars.join(', ')}.`
    : null;

const secureStoreAdapter = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

export const supabase =
  supabaseConfigError === null
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: secureStoreAdapter,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

export function attachAutoRefreshListener() {
  if (!supabase) {
    return () => {};
  }

  const handleStateChange = (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  };

  handleStateChange(AppState.currentState);
  const subscription = AppState.addEventListener('change', handleStateChange);
  return () => {
    subscription.remove();
    supabase.auth.stopAutoRefresh();
  };
}
