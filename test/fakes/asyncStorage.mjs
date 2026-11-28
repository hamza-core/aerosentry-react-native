const data = new Map();
export default {
  getItem: async (k) => (data.has(k) ? data.get(k) : null),
  setItem: async (k, v) => { data.set(k, v); },
  removeItem: async (k) => { data.delete(k); },
};
