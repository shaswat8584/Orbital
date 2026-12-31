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

const CHUNK_SIZE = 1800;

function chunkCountKey(key) {
  return `${key}.__chunks`;
}

function chunkPartKey(key, index) {
  return `${key}.__${index}`;
}

async function deleteStoredChunks(store, key, fromIndex = 0) {
  if (typeof store?.getItemAsync !== 'function' || typeof store?.deleteItemAsync !== 'function') {
    return;
  }
  const countRaw = await store.getItemAsync(chunkCountKey(key));
  const count = countRaw != null ? Number.parseInt(countRaw, 10) : 0;
  if (Number.isInteger(count) && count > fromIndex) {
    for (let i = fromIndex; i < count; i += 1) {
      await store.deleteItemAsync(chunkPartKey(key, i));
    }
  }
  if (fromIndex === 0) {
    await store.deleteItemAsync(chunkCountKey(key));
  }
}

export function createChunkedSecureStore(store = SecureStore, chunkSize = CHUNK_SIZE) {
  return {
    async getItem(key) {
      if (typeof store?.getItemAsync !== 'function') {
        return null;
      }
      const countRaw = await store.getItemAsync(chunkCountKey(key));
      if (countRaw != null) {
        const count = Number.parseInt(countRaw, 10);
        if (Number.isInteger(count) && count > 0) {
          const parts = [];
          for (let i = 0; i < count; i += 1) {
            const part = await store.getItemAsync(chunkPartKey(key, i));
            if (part == null) {
              return null;
            }
            parts.push(part);
          }
          return parts.join('');
        }
      }
      return store.getItemAsync(key);
    },
    async setItem(key, value) {
      if (typeof store?.setItemAsync !== 'function') {
        return;
      }
      if (value == null) {
        await this.removeItem(key);
        return;
      }
      const serialized = String(value);
      if (serialized.length <= chunkSize) {
        await deleteStoredChunks(store, key, 0);
        await store.setItemAsync(key, serialized);
        return;
      }
      const nextCount = Math.ceil(serialized.length / chunkSize);
      for (let i = 0; i < nextCount; i += 1) {
        const slice = serialized.slice(i * chunkSize, (i + 1) * chunkSize);
        await store.setItemAsync(chunkPartKey(key, i), slice);
      }
      await deleteStoredChunks(store, key, nextCount);
      await store.setItemAsync(chunkCountKey(key), String(nextCount));
      if (typeof store?.deleteItemAsync === 'function') {
        await store.deleteItemAsync(key);
      }
    },
    async removeItem(key) {
      if (typeof store?.deleteItemAsync !== 'function') {
        return;
      }
      await deleteStoredChunks(store, key, 0);
      await store.deleteItemAsync(key);
    },
  };
}

const secureStoreAdapter = createChunkedSecureStore(SecureStore, CHUNK_SIZE);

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
