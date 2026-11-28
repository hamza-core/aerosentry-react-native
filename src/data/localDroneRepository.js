import AsyncStorage from '@react-native-async-storage/async-storage';

import { AppError } from '../domain/errors';

// DATA - DEMO drones, kept on this phone. The server's drone functions are not built yet (they answer 501), so there
// is no real drone, no real telemetry and no real battery reading. The preflight check is SIMULATED, as in the iOS
// app: a telemetry host that ends in .99 "cannot be reached"; every other address "connects" with 92% battery.
// When the server has drones, only this class is replaced.
const key = (property) => `drones.${property.id}`;

export class LocalDroneRepository {
  async drones(property) {
    const text = await AsyncStorage.getItem(key(property));
    return text ? JSON.parse(text) : [];
  }

  async check(drone) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const host = drone.telemetryAddress.split(':')[0];
    if (host.endsWith('.99')) throw new AppError(`The app could not reach the drone at ${drone.telemetryAddress}.`);
    return { batteryPercent: 92, cameraWorks: true, gridOnline: true };
  }

  async save(drone, property) {
    const list = await this.drones(property);
    const saved = drone.id ? drone : { ...drone, id: String(Date.now()) };
    const index = list.findIndex((d) => d.id === saved.id);
    if (index >= 0) list[index] = saved;
    else list.push(saved);
    await AsyncStorage.setItem(key(property), JSON.stringify(list));
    return saved;
  }

  async delete(drone, property) {
    const list = (await this.drones(property)).filter((d) => d.id !== drone.id);
    await AsyncStorage.setItem(key(property), JSON.stringify(list));
  }
}
