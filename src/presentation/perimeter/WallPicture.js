import { LiveVideo } from '../cameras/LiveVideo';
import { cellOverlay } from './overlay';
import { PictureCanvas } from './PictureCanvas';

// The camera picture of a wall with its cells drawn on top. With a camera it is the live video; the shape follows the
// picture the wall was drawn on, so the cells sit where they were marked.
export function WallPicture({ wall, camera, chip, highlightedCellId }) {
  const a = wall.annotation;
  const ratio = a && a.frameWidth > 0 && a.frameHeight > 0 ? a.frameWidth / a.frameHeight : 16 / 9;
  const overlay = cellOverlay(wall, highlightedCellId);
  return (
    <PictureCanvas
      ratio={ratio} paths={overlay.paths} labels={overlay.labels} hint={chip}
      background={camera ? <LiveVideo camera={camera} /> : undefined}
    />
  );
}
