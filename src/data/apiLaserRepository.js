import { guard } from './apiErrors';
import { network } from './networkLayer';

// DATA - the live laser grid and the drones' live position (the same calls as the web app).
//   GET  /laser-grids/live       what the beams show right now
//   GET  /laser-grids/cuts       the last cuts
//   POST /laser-grids/simulate   admins: pretend beams are cut, to test without the lasers ([] and [] = all clear)
//   GET  /drones/list            the drones, each with its live status
// After the first load the server PUSHES changes (alertLive.onLaserState / onDroneStatus).
//
// The beams cut the ground into equal CELLS: 4 X beams and 4 Y beams make 5 x 5 cells. Numbers are DRONE coordinates:
// (0,0) is the cell in the corner the drone starts from. Someone who cuts X beam x and Y beam y is in CELL (x, y).
export class ApiLaserRepository {
  async live(property, gridId) {
    return guard(() => network.get('/laser-grids/live', { propertyId: property.id, gridId }));
  }

  async cuts(property, gridId, take = 30) {
    return guard(() => network.get('/laser-grids/cuts', { propertyId: property.id, gridId, take: String(take) }));
  }

  async simulate(property, gridId, cutX, cutY) {
    return guard(() => network.send('/laser-grids/simulate', 'POST', { query: { propertyId: property.id, gridId }, body: { cutX, cutY } }));
  }

  // only the live status of each drone (x, y in cells, countX / countY = beams crossed, status ...)
  async drones(property) {
    const list = await guard(() => network.get('/drones/list', { propertyId: property.id }));
    return list.map((d) => d.status);
  }
}

// "cell (2,1)", "column x2 (no row yet)" or "Clear"
export function laserPositionText(state) {
  if (state.points.length) return state.points.map((p) => `cell (${p.x},${p.y})`).join('  ');
  if (state.cutX.length) return `column x${state.cutX.join(', x')} (no row yet)`;
  if (state.cutY.length) return `row y${state.cutY.join(', y')} (no column yet)`;
  return 'Clear';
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
