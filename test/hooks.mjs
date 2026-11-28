const fakes = {
  '@react-native-async-storage/async-storage': './fakes/asyncStorage.mjs',
  'expo-secure-store': './fakes/secureStore.mjs',
  'expo/fetch': './fakes/expoFetch.mjs',
};

export async function resolve(specifier, context, next) {
  if (fakes[specifier]) return { url: new URL(fakes[specifier], import.meta.url).href, shortCircuit: true };
  try {
    return await next(specifier, context);
  } catch (error) {
    // the app imports './file' without ".js", which Node does not allow by itself
    if (specifier.startsWith('.')) return next(`${specifier}.js`, context);
    throw error;
  }
}

export async function load(url, context, next) {
  if (url.includes('/src/') && url.endsWith('.js')) return next(url, { ...context, format: 'module' });
  return next(url, context);
}
