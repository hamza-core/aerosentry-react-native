import * as SecureStore from 'expo-secure-store';

// DATA - keeps the login token in Android's encrypted storage (never in plain storage).
// The token is also held in memory so the network layer can read it without waiting.
const key = 'accessToken';
let token = null;

export const TokenStore = {
  get: () => token,

  async save(value) {
    token = value;
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // no secure storage here: the in-memory token is enough
    }
  },

  async delete() {
    token = null; // gone for the network layer immediately
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // nothing stored
    }
  },
};
