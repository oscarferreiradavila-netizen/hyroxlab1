import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, Workout, PersonalRecord, ChatMessage, StatEntry } from '../types/training';

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface UserCloudSnapshot {
  profile: UserProfile;
  workouts: Workout[];
  records: PersonalRecord[];
  chatHistory: ChatMessage[];
  statEntries: StatEntry[];
}

const CLOUD_CONFIG_KEY = '@hyroxlab_cloud_config';
const TABLE_NAME = 'hyroxlab_sync';

function cleanUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function getHeaders(anonKey: string): Record<string, string> {
  const key = anonKey.trim();
  return {
    'Content-Type': 'application/json',
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
}

export const cloudSyncService = {
  async getConfig(): Promise<CloudConfig | null> {
    try {
      const raw = await AsyncStorage.getItem(CLOUD_CONFIG_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CloudConfig;
      if (parsed.supabaseUrl?.trim() && parsed.supabaseAnonKey?.trim()) {
        return {
          supabaseUrl: cleanUrl(parsed.supabaseUrl),
          supabaseAnonKey: parsed.supabaseAnonKey.trim(),
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  async saveConfig(config: CloudConfig): Promise<void> {
    const clean: CloudConfig = {
      supabaseUrl: cleanUrl(config.supabaseUrl),
      supabaseAnonKey: config.supabaseAnonKey.trim(),
    };
    await AsyncStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(clean));
  },

  async clearConfig(): Promise<void> {
    await AsyncStorage.removeItem(CLOUD_CONFIG_KEY);
  },

  async testConnection(config: CloudConfig): Promise<{ ok: boolean; message: string }> {
    const url = cleanUrl(config.supabaseUrl);
    const key = config.supabaseAnonKey.trim();
    if (!url.startsWith('http') || !key) {
      return { ok: false, message: 'Introduce una URL válida (https://...supabase.co) y la Anon Key.' };
    }
    try {
      const res = await fetch(`${url}/rest/v1/${TABLE_NAME}?select=user_id&limit=1`, {
        headers: getHeaders(key),
      });
      if (res.ok) {
        return { ok: true, message: '¡Conectado correctamente a tu nube de Supabase!' };
      }
      const errText = await res.text();
      if (res.status === 404 || errText.includes('hyroxlab_sync')) {
        return {
          ok: false,
          message: 'Conexión OK, pero falta crear la tabla "hyroxlab_sync" en SQL Editor de Supabase.',
        };
      }
      return { ok: false, message: `Error HTTP ${res.status}: ${errText.slice(0, 120)}` };
    } catch (e: any) {
      return { ok: false, message: `Error de red: ${e?.message || 'Sin conexión'}` };
    }
  },

  async pullUserData(userId: string): Promise<UserCloudSnapshot | null> {
    const cfg = await this.getConfig();
    if (!cfg) return null;
    try {
      const res = await fetch(
        `${cfg.supabaseUrl}/rest/v1/${TABLE_NAME}?user_id=eq.${encodeURIComponent(userId)}&select=data`,
        { headers: getHeaders(cfg.supabaseAnonKey) }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
        return rows[0].data as UserCloudSnapshot;
      }
      return null;
    } catch (e) {
      console.warn('[CloudSync] pull failed:', e);
      return null;
    }
  },

  async pushUserData(userId: string, snapshot: UserCloudSnapshot): Promise<boolean> {
    const cfg = await this.getConfig();
    if (!cfg) return false;
    try {
      const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${TABLE_NAME}?on_conflict=user_id`, {
        method: 'POST',
        headers: {
          ...getHeaders(cfg.supabaseAnonKey),
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          user_id: userId,
          data: snapshot,
          updated_at: new Date().toISOString(),
        }),
      });
      return res.ok;
    } catch (e) {
      console.warn('[CloudSync] push failed:', e);
      return false;
    }
  },
};
