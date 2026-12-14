import { guard } from './apiErrors';
import { network } from './networkLayer';

// DATA - the live laser grid and the drones' live position (the same calls as the web app).
//   GET  /laser-grids/live       what the beams show right now
//   GET  /laser-grids/cuts       the last cuts
//   GET  /drones/list            the drones, each with its live status
// After the first load the server PUSHES changes (alertLive.onLaserState / onDroneStatus).
//
// The drone has no GPS: it flies THROUGH the laser grid and cuts a beam each time it crosses one. The backend counts the
// crossings (forward = one cell on, the same beam again = back) and works out the drone's cell. The beams cut the ground
// into equal CELLS: 4 X beams and 4 Y beams make 5 x 5 cells. Numbers are DRONE coordinates; (0,0) is the drone's home.
export class ApiLaserRepository {
  async live(property, gridId) {
    return guard(() => network.get('/laser-grids/live', { propertyId: property.id, gridId }));
  }

  async cuts(property, gridId, take = 30) {
    return guard(() => network.get('/laser-grids/cuts', { propertyId: property.id, gridId, take: String(take) }));
  }

  // only the live status of each drone (x, y in cells, countX / countY = beams crossed, status ...)
  async drones(property) {
    const list = await guard(() => network.get('/drones/list', { propertyId: property.id }));
    return list.map((d) => d.status);
  }
}

// The cell the drone is in, counted from the lasers (null = none crossed yet: still cell 0), with "· home" at (0,0).
export function laserPositionText(state) {
  const x = state.droneX == null ? 0 : state.droneX;
  const y = state.droneY == null ? 0 : state.droneY;
  return `cell (${x},${y})${x === 0 && y === 0 ? ' · home' : ''}`;
}

export function droneStatusText(d) {
  switch (d.status) {
    case 'Idle': return 'At home';
    case 'Navigating': return `Flying to cell (${d.targetX},${d.targetY})`;
    case 'Arrived': return `Over cell (${d.countX},${d.countY})`;
    case 'Returning': return 'Returning home';
    default: return d.status;
  }
}
