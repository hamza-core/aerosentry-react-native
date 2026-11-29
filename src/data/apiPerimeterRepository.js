import { AppError } from '../domain/errors';
import { annotationIsComplete, copyWall, sameSquare } from '../domain/perimeter';
import { guard } from './apiErrors';
import { network } from './networkLayer';

// DATA - the real server for walls, wall cells and laser grids.
//
// The app saves "the whole wall" in one call (rename, cells, grid, routes ...). The server has one call for each part,
// so saveWall first reads the wall as the server has it, then sends ONLY the parts that changed:
//   1. the wall itself (name, annotation, laser grid)   -> walls/create or walls/update
//   2. the cells (labels, lengths, four corners)        -> walls/save-cells
//   3. the laser route of each cell that changed        -> walls/set-cell-route
// Changing the laser grid clears the routes on the server (they belonged to the old grid), as the app expects.

// ---- converting between the app's objects and the server's JSON
const toXY = (p) => [p.x, p.y];
const toPoint = ([x, y]) => ({ x, y });
const toSquare = (r) => ({ row: r.row, column: r.col });
const inOrder = (cells) => [...cells].sort((a, b) => a.position - b.position);
const cornersOf = (c) => [c.topLeft, c.bottomLeft, c.topRight, c.bottomRight].map(toPoint);

const toAnnotation = (j) => ({
  top: j.wallTopPoints.map(toPoint),
  bottom: j.wallBottomPoints.map(toPoint),
  frameWidth: j.frameWidth,
  frameHeight: j.frameHeight,
});

const toWall = (j) => ({
  id: j.id,
  name: j.name,
  cameraId: j.cameraId,
  laserGridId: j.laserGridId ?? null,
  annotation: toAnnotation(j),
  cameraSquare: j.cameraGridRow == null ? null : { row: j.cameraGridRow, column: j.cameraGridCol },
  detectionEnabled: j.detectionEnabled ?? false,
  cells: inOrder(j.cells).map((c) => ({
    id: c.id, label: c.label, lengthMeters: c.lengthMeters, corners: cornersOf(c), route: c.route.map(toSquare),
  })),
});

const toGrid = (j) => ({ id: j.id, name: j.name, columns: j.columns, rows: j.rows, squareSize: j.squareSizeMeters });

const wallBody = (name, cameraId, a, laserGridId, row, col) => ({
  name,
  cameraId,
  frameWidth: a.frameWidth,
  frameHeight: a.frameHeight,
  wallTopPoints: a.top.map(toXY),
  wallBottomPoints: a.bottom.map(toXY),
  laserGridId,
  cameraGridRow: row,
  cameraGridCol: col,
});

// The app's corner order is top left, bottom left, top right, bottom right.
const cellBody = (c) => ({
  label: c.label,
  lengthMeters: c.lengthMeters,
  topLeft: toXY(c.corners[0]),
  bottomLeft: toXY(c.corners[1]),
  topRight: toXY(c.corners[2]),
  bottomRight: toXY(c.corners[3]),
});

const samePoints = (a, b) =>
  a.length === b.length && a.every((p, i) => Math.abs(p.x - b[i].x) < 1e-9 && Math.abs(p.y - b[i].y) < 1e-9);
const sameAnnotation = (a, b) =>
  a.frameWidth === b.frameWidth && a.frameHeight === b.frameHeight && samePoints(a.top, b.top) && samePoints(a.bottom, b.bottom);
const sameRoute = (a, b) => a.length === b.length && a.every((s, i) => sameSquare(s, b[i]));

// Same cells in the same order, with the same length and the same four corners?
function sameGeometry(cells, serverCells) {
  const sorted = inOrder(serverCells);
  return cells.length === sorted.length && cells.every((cell, i) =>
    cell.label === sorted[i].label &&
    Math.abs(cell.lengthMeters - sorted[i].lengthMeters) < 1e-9 &&
    samePoints(cell.corners, cornersOf(sorted[i])));
}

export class ApiPerimeterRepository {
  async walls(property) {
    return (await guard(() => network.get('/walls/list', { propertyId: property.id }))).map(toWall);
  }

  async grids(property) {
    return (await guard(() => network.get('/laser-grids/list', { propertyId: property.id }))).map(toGrid);
  }

  // A refused grid change (409) carries the server's own words ("used by a wall", "outside the smaller grid").
  async saveGrid(grid, property) {
    const body = { name: grid.name, rows: grid.rows, columns: grid.columns, squareSizeMeters: grid.squareSize };
    return toGrid(await guard(() => (grid.id
      ? network.send('/laser-grids/update', 'PUT', { query: { propertyId: property.id, gridId: grid.id }, body })
      : network.send('/laser-grids/create', 'POST', { query: { propertyId: property.id }, body }))));
  }

  async deleteGrid(grid, property) {
    await guard(() => network.delete('/laser-grids/delete', { propertyId: property.id, gridId: grid.id }));
  }

  async validate(wall, property) {
    const result = await guard(() => network.get('/walls/validate', { propertyId: property.id, wallId: wall.id }));
    return { ready: result.status === 'Valid', problems: result.problems ?? [] };
  }

  async deleteWall(wall, property) {
    await guard(() => network.delete('/walls/delete', { propertyId: property.id, wallId: wall.id }));
  }

  saveWall(wall, property) {
    return guard(() => (wall.id ? this.updateWall(wall, property) : this.createWall(wall, property)), {
      conflict: 'A wall with this name already exists. Choose a different name.',
    });
  }

  // ---- a new wall: the server needs the camera and the annotation from the start
  async createWall(wall, property) {
    if (!wall.cameraId) throw new AppError('Choose a camera for this wall.');
    if (!annotationIsComplete(wall.annotation)) {
      throw new AppError('Mark the wall on the camera picture first: two points on its top edge and two on its bottom edge.');
    }
    const json = await network.send('/walls/create', 'POST', {
      query: { propertyId: property.id },
      body: wallBody(wall.name, wall.cameraId, wall.annotation, wall.laserGridId, null, null),
    });
    if (wall.cells.length === 0) return toWall(json);
    return this.updateWall({ ...copyWall(wall), id: json.id }, property);
  }

  // ---- an existing wall: compare with the server, send only what changed
  async updateWall(wall, property) {
    const query = { propertyId: property.id, wallId: wall.id };
    let current = await network.get('/walls/get', query);

    // 1. the wall itself
    if (!wall.cameraId) throw new AppError('Choose a camera for this wall.');
    if (wall.cameraId !== current.cameraId) {
      throw new AppError("The wall is marked on its camera's picture, so the camera cannot be changed. Delete the wall and create it again with the other camera.");
    }
    const annotation = wall.annotation ?? toAnnotation(current);
    const gridChanged = wall.laserGridId !== (current.laserGridId ?? null);
    // undefined = leave it as the server has it; a different grid always clears it
    const kept = current.cameraGridRow == null ? null : { row: current.cameraGridRow, column: current.cameraGridCol };
    const camera = gridChanged ? null : wall.cameraSquare === undefined ? kept : wall.cameraSquare;
    const cameraMoved = !gridChanged && (camera === null ? kept !== null : !sameSquare(camera, kept));
    if (wall.name !== current.name || gridChanged || cameraMoved || !sameAnnotation(annotation, toAnnotation(current))) {
      current = await network.send('/walls/update', 'PUT', {
        query,
        body: wallBody(wall.name, current.cameraId, annotation, wall.laserGridId, camera?.row ?? null, camera?.column ?? null),
      });
    }

    // 2. the cells
    if (!sameGeometry(wall.cells, current.cells)) {
      await network.send('/walls/save-cells', 'PUT', { query, body: wall.cells.map(cellBody) });
      current = await network.get('/walls/get', query);
    }

    // 3. the laser route of each cell that changed (cells are matched by label)
    for (const cell of wall.cells) {
      const server = current.cells.find((c) => c.label.toLowerCase() === cell.label.toLowerCase());
      if (server && !sameRoute(cell.route, server.route.map(toSquare))) {
        await network.send('/walls/set-cell-route', 'PUT', {
          query: { ...query, cellId: server.id },
          body: cell.route.map((s) => ({ row: s.row, col: s.column })),
        });
      }
    }
    return toWall(await network.get('/walls/get', query));
  }
}
