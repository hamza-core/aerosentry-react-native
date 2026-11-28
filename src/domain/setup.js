import { AppError } from './errors';
import { wallIsMapped, wallIsMarked } from './perimeter';

// DOMAIN - how far the property setup has got. The Overview checklist and the empty states use this one model.
export const SetupSteps = [
  { key: 'camera', title: 'Camera sources', pending: '0 configured', finished: 'Done' },
  { key: 'wallCalibration', title: 'Wall calibration', pending: 'Not configured', finished: 'Done' },
  { key: 'laserGrid', title: 'Laser grid', pending: 'Not configured', finished: 'Done' },
  { key: 'mapping', title: 'Laser-grid mapping', pending: 'Not configured', finished: 'Done' },
  { key: 'drone', title: 'Drone', pending: 'Not registered', finished: 'Registered' },
  { key: 'automaticResponse', title: 'Automatic response', pending: 'Not activated', finished: 'Activated' },
];

// Worked out from the real lists. The drone step counts the DEMO drones on this phone (the server has none yet) and
// is not needed to start watching.
export function setupStatus({ cameras, walls, grids, droneCount = 0 }) {
  const done = {
    camera: cameras.length > 0,
    wallCalibration: walls.length > 0 && walls.every(wallIsMarked),
    laserGrid: grids.length > 0,
    mapping: walls.length > 0 && walls.every(wallIsMapped),
    drone: droneCount > 0,
    automaticResponse: walls.length > 0 && walls.every((w) => w.detectionEnabled),
  };
  return {
    done,
    doneCount: SetupSteps.filter((s) => done[s.key]).length,
    valueText: (step) => {
      if (step.key === 'camera' && cameras.length > 0) return `${cameras.length} configured`;
      return done[step.key] ? step.finished : step.pending;
    },
    // what is still missing before the automatic response can be switched on
    missingForResponse: SetupSteps.filter((s) => s.key !== 'automaticResponse' && s.key !== 'drone' && !done[s.key])
      .map((s) => s.title.toLowerCase()),
  };
}

// Automatic response: with no drone yet, switching it ON means the system starts WATCHING every wall of the property
// (the intrusion model looks at the camera pictures). A person at a watched wall raises an alert.
export const responseThresholds = [50, 60, 70, 75, 80, 85, 90, 95]; // the confidence choices (percent)
export const defaultThreshold = 85;

export class ResponseService {
  constructor(repository) {
    this.repository = repository;
  }

  // Switching it on needs the setup finished (the drone is not part of it: the server has none yet).
  async activate(status, thresholdPercent, property) {
    if (status.missingForResponse.length > 0) {
      throw new AppError(`Finish the setup before activating: ${status.missingForResponse.join(', ')}.`);
    }
    return this.repository.setWatching(true, thresholdPercent, property);
  }

  modelStatus() {
    return this.repository.modelStatus();
  }

  deactivate(property) {
    return this.repository.setWatching(false, defaultThreshold, property);
  }
}
