import { guard } from './apiErrors';
import { network } from './networkLayer';

// DATA - "automatic response" on the real server. With no drone yet, ACTIVATING it means the system starts WATCHING:
// detection/start on every wall of the property. DEACTIVATING stops it. The ingest worker must be running to send
// the camera pictures. thresholdPercent is how sure the model must be (0 to 100).
export class ApiResponseRepository {
  // Is the intrusion model service running? { available, device, message }
  modelStatus() {
    return guard(() => network.get('/ml/health'));
  }

  setWatching(on, thresholdPercent, property) {
    return guard(async () => {
      for (const wall of await network.get('/walls/list', { propertyId: property.id })) {
        const query = { propertyId: property.id, wallId: wall.id };
        if (on) {
          await network.send('/detection/start', 'POST', { query: { ...query, threshold: (thresholdPercent / 100).toFixed(2) } });
        } else if (wall.detectionEnabled) {
          await network.send('/detection/stop', 'POST', { query });
        }
      }
    });
  }
}
