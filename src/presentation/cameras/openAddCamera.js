import { CreateWallScreen } from '../perimeter/WallScreens';
import { services, Session } from '../session';
import { AddCameraScreen } from './AddCameraScreen';

// Starts the add-camera flow, refreshes the lists, and opens "Create Wall" when that was chosen at the end.
export async function openAddCamera(nav, onReload) {
  const result = await nav.push(AddCameraScreen);
  await onReload();
  if (result !== 'wall') return;
  const cameras = await services.cameras.cameras(Session.property);
  const existing = await services.perimeter.walls(Session.property);
  await nav.push(CreateWallScreen, { cameras, existing });
  await onReload();
}
