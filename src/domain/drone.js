import { AppError, toInt } from './errors';

// DOMAIN - drones. The server has no drone feature yet, so the drone data lives on this phone
// (see LocalDroneRepository) and the screens say so.
// { id, name, model, telemetryAddress, laserGridId, homeCell: {row, column}, batteryPercent, state }
export const droneStateTitle = (d) => (d.state === 'offline' ? 'Offline' : 'Docked and ready');
export const droneSubtitle = (d) => `Battery ${d.batteryPercent}% · ${d.model}`;

export const batteryOk = (check) => check.batteryPercent > 30;
export const checkPassed = (check) => batteryOk(check) && check.cameraWorks && check.gridOnline;

export class DroneService {
  constructor(repository) {
    this.repository = repository;
  }

  drones(property) { return this.repository.drones(property); }
  check(drone) { return this.repository.check(drone); }
  delete(drone, property) { return this.repository.delete(drone, property); }

  // Checks the form and returns a drone ready to be tested.
  async prepare(form, grids, property) {
    const name = form.name.trim();
    const model = form.model.trim();
    if (!name) throw new AppError('Enter a drone name.');
    if (!model) throw new AppError('Enter the drone model.');
    const telemetry = form.telemetry.trim();
    const parts = telemetry.split(':');
    const port = parts.length === 2 ? toInt(parts[1]) : null;
    if (parts.length !== 2 || !parts[0] || port === null || port < 1 || port > 65535) {
      throw new AppError('Enter the telemetry address as host:port, for example 192.168.1.80:14550.');
    }
    const grid = grids.find((g) => g.id === form.laserGridId);
    if (!grid) throw new AppError('Choose the laser grid the drone navigates with.');
    const home = form.homeCell;
    if (!home || home.row >= grid.rows || home.column >= grid.columns) {
      throw new AppError('Tap the grid square where the drone is docked.');
    }
    const existing = await this.repository.drones(property);
    if (existing.some((d) => d.id !== form.editingId && d.name.toLowerCase() === name.toLowerCase())) {
      throw new AppError('A drone with this name already exists. Choose a different name.');
    }
    return {
      id: form.editingId ?? '', name, model, telemetryAddress: telemetry, laserGridId: grid.id,
      homeCell: home, batteryPercent: 0, state: 'dockedReady',
    };
  }

  // Saving needs a passed preflight check.
  async save(drone, check, property) {
    if (!checkPassed(check)) throw new AppError('The preflight check failed. Fix the failing item and test again.');
    return this.repository.save({ ...drone, batteryPercent: check.batteryPercent }, property);
  }
}
