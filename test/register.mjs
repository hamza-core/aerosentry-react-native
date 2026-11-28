// Lets Node run the app's real domain and data code (npm test):
// phone-only modules are swapped for the small stand-ins in test/fakes.
import { register } from 'node:module';

register('./hooks.mjs', import.meta.url);
