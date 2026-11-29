// DEVELOPMENT TEST ONLY - a second way to start the app, used to drive it in the iOS simulator. The normal app
// (index.js) never loads anything in this folder. Build with ENTRY_FILE=e2e/index.js to get the test build.
//
// It lets React report its tree of screens to us, answers the phone's confirm dialogs, then starts the real app.
const roots = new Set();
globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
  supportsFiber: true,
  renderers: new Map(),
  inject() { return 1; },
  onCommitFiberRoot(_, root) { roots.add(root); },
  onCommitFiberUnmount() {},
  onPostCommitFiberRoot() {},
  onScheduleFiberRoot() {},
  checkDCE() {},
};
const dialogs = [];
require('react-native').Alert.alert = (title, message, buttons) => dialogs.push({ title, message, buttons });

require('../index');
require('./steps').run({ roots, dialogs });
