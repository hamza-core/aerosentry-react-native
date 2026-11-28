import AsyncStorage from '@react-native-async-storage/async-storage';

// DATA - the notification choices, the storage figures and the appearance, kept on this phone. The server has no
// settings functions yet (Feature 10). The storage numbers (used / total) are DEMO values, not a real disk reading.
async function read(key, fallback) {
  try {
    const text = await AsyncStorage.getItem(key);
    return text === null ? fallback : JSON.parse(text);
  } catch {
    return fallback;
  }
}

const write = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value));

export const storageDemo = { totalGB: 256, usedGB: 84, retentionChoices: [7, 14, 30, 60, 90] };

export const LocalSettings = {
  // ---- notifications (per user)
  notifications: (userId) =>
    read(`notifications.${userId}`, { intruderDetected: true, missionFailures: true, cameraOffline: false }),
  saveNotifications: (userId, value) => write(`notifications.${userId}`, value),

  // ---- storage and retention (per property)
  retentionDays: (propertyId) => read(`retention.${propertyId}`, 30),
  saveRetentionDays: (propertyId, days) => write(`retention.${propertyId}`, days),

  // ---- appearance: 'system', 'light' or 'dark'
  appearance: () => read('appearance', 'system'),
  saveAppearance: (value) => write('appearance', value),

  // ---- the confidence chosen for the automatic response (per property)
  responseThreshold: (propertyId, fallback) => read(`responseThreshold.${propertyId}`, fallback),
  saveResponseThreshold: (propertyId, value) => write(`responseThreshold.${propertyId}`, value),
};
