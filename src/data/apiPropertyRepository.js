import AsyncStorage from '@react-native-async-storage/async-storage';

import { guard } from './apiErrors';
import { network } from './networkLayer';

// DATA - the real server for properties. The server already returns only what this person may see: an admin's own
// properties, or the properties a guard is assigned to (with the address hidden, which we show as empty).
// "Which property is selected" is only a screen choice, so it is kept on this phone.
const selectedKey = (user) => `selectedProperty.${user.id}`;

const toProperty = (j) => ({
  id: j.id, name: j.name, address: j.address ?? '', latitude: j.latitude ?? null, longitude: j.longitude ?? null, note: j.note ?? '',
});

const toBody = (p) => ({
  name: p.name,
  address: p.address,
  note: p.note || null,
  ...(p.latitude !== null ? { latitude: p.latitude } : {}),
  ...(p.longitude !== null ? { longitude: p.longitude } : {}),
});

export class ApiPropertyRepository {
  async properties() {
    const list = await guard(() => network.get('/properties/list'));
    return list.map(toProperty);
  }

  async currentProperty(user) {
    const all = await this.properties();
    const selected = await AsyncStorage.getItem(selectedKey(user));
    return all.find((p) => p.id === selected) ?? all[0] ?? null;
  }

  async register(property, user) {
    const saved = toProperty(await guard(() => network.send('/properties/create', 'POST', { body: toBody(property) })));
    await AsyncStorage.setItem(selectedKey(user), saved.id);
    // Keep "a guard works for the administrator": give every existing guard access to the new property.
    // Best effort: the property is already created, so a failure here must not make registration fail.
    try {
      for (const g of await network.get('/guards/list')) {
        await network.send('/properties/assign-guard', 'PUT', { query: { propertyId: saved.id, guardId: g.id } });
      }
    } catch {
      // the guard can be assigned again later
    }
    return saved;
  }

  async select(property, user) {
    await AsyncStorage.setItem(selectedKey(user), property.id);
  }

  // The server REPLACES the whole property on update, so every field (the note too) is sent back.
  async update(property) {
    const query = { propertyId: property.id };
    return toProperty(await guard(() => network.send('/properties/update', 'PUT', { query, body: toBody(property) })));
  }

  async delete(property, user) {
    await guard(() => network.delete('/properties/delete', { propertyId: property.id }));
    if ((await AsyncStorage.getItem(selectedKey(user))) === property.id) await AsyncStorage.removeItem(selectedKey(user));
  }
}
