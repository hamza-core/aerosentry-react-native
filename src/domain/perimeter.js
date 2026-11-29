import { AppError, toInt, toNumber } from './errors';

// DOMAIN - walls, wall cells, the wall annotation and laser grids.
//   point       { x, y }          0 to 1 on the camera picture (0,0 = top left), so it works for any picture size
//   square      { row, column }   one laser square; row 0 is nearest the wall
//   cell        { id, label, lengthMeters, corners: point[], route: square[] }
//   annotation  { top: point[2..100], bottom: point[2..100], frameWidth, frameHeight }   see wallDrawing.js
//   wall        { id, name, cameraId, cells, laserGridId, cameraSquare: square|null, annotation, detectionEnabled }
//   grid        { id, name, columns, rows, squareSize }

// The four corners of a cell are tapped in this order.
export const CellCorners = [
  { title: 'Top left', short: 'TL' },
  { title: 'Bottom left', short: 'BL' },
  { title: 'Top right', short: 'TR' },
  { title: 'Bottom right', short: 'BR' },
];

export const squareKey = (s) => `${s.row},${s.column}`;
export const sameSquare = (a, b) => !!a && !!b && a.row === b.row && a.column === b.column;

export const newCell = (id, label) => ({ id, label, lengthMeters: 10, corners: [], route: [] });
export const copyCell = (c) => ({ ...c, corners: [...c.corners], route: [...c.route] });
export const copyWall = (w) => ({ ...w, cells: w.cells.map(copyCell) });

export const cellIsMarked = (c) => c.corners.length === CellCorners.length;
export const cellIsLinked = (c) => c.route.length > 0;

export const minEdgePoints = 2;
export const maxEdgePoints = 100;
export const isValidEdge = (points) => points.length >= minEdgePoints && points.length <= maxEdgePoints;
export const annotationIsComplete = (a) =>
  !!a && isValidEdge(a.top) && isValidEdge(a.bottom) && a.frameWidth > 0 && a.frameHeight > 0;

export const wallLength = (w) => w.cells.reduce((sum, c) => sum + c.lengthMeters, 0);
export const wallIsAnnotated = (w) => annotationIsComplete(w.annotation);
export const wallIsMarked = (w) => w.cells.length > 0 && w.cells.every(cellIsMarked);
export const wallCellsAreLinked = (w) => w.laserGridId != null && w.cells.length > 0 && w.cells.every(cellIsLinked);
// The same rule as the web app and the server: all cells linked AND the camera's position set.
export const wallIsMapped = (w) => wallCellsAreLinked(w) && !!w.cameraSquare;

// 10 -> "10", 3.5 -> "3.5"
export const meters = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// Where a cell starts and ends along the wall, in metres: "0-10 m"
export function rangeText(wall, cell) {
  let start = 0;
  for (const other of wall.cells) {
    if (other.id === cell.id) return `${meters(start)}-${meters(start + other.lengthMeters)} m`;
    start += other.lengthMeters;
  }
  return '0-0 m';
}

export function wallStatusText(w) {
  if (w.cells.length === 0) return 'No cells';
  if (!wallIsMarked(w)) return 'Not marked';
  if (w.laserGridId == null) return 'No grid';
  if (!wallCellsAreLinked(w)) return 'Unlinked';
  return wallIsMapped(w) ? 'Mapped' : 'No camera position';
}

export const gridSizeText = (g) => `${g.columns} × ${g.rows} · ${meters(g.squareSize)} m squares`;

const markWallMessage = 'Mark the wall on the camera picture first: two points on its top edge and two on its bottom edge.';
const duplicateWallMessage = 'A wall with this name already exists. Choose a different name.';

export class PerimeterService {
  constructor(repository) {
    this.repository = repository;
  }

  walls(property) { return this.repository.walls(property); }
  grids(property) { return this.repository.grids(property); }
  deleteWall(wall, property) { return this.repository.deleteWall(wall, property); }
  // Asks the server whether the wall is ready: { ready, problems: [] }
  validate(wall, property) { return this.repository.validate(wall, property); }

  // Where the wall's camera stands on the laser grid. The server needs it to call the wall ready.
  async setCameraSquare(square, wall, property) {
    if (!wall.laserGridId) throw new AppError('Choose a laser grid first.');
    return this.repository.saveWall({ ...copyWall(wall), cameraSquare: square }, property);
  }

  // ---- walls

  async createWall(name, cameraId, annotation, property) {
    name = name.trim();
    if (!name) throw new AppError('Enter a wall name.');
    if (!cameraId) throw new AppError('Choose a camera for this wall.');
    if (!annotationIsComplete(annotation)) throw new AppError(markWallMessage);
    const existing = await this.repository.walls(property);
    if (existing.some((w) => w.name.toLowerCase() === name.toLowerCase())) throw new AppError(duplicateWallMessage);
    return this.repository.saveWall(
      { id: '', name, cameraId, annotation, cells: [], laserGridId: null, detectionEnabled: false },
      property,
    );
  }

  async rename(wall, name, property) {
    name = name.trim();
    if (!name) throw new AppError('Enter a wall name.');
    const existing = await this.repository.walls(property);
    if (existing.some((w) => w.id !== wall.id && w.name.toLowerCase() === name.toLowerCase())) {
      throw new AppError(duplicateWallMessage);
    }
    return this.repository.saveWall({ ...copyWall(wall), name }, property);
  }

  // Draws the wall again on a camera picture (replaces the old annotation).
  async saveAnnotation(annotation, wall, property) {
    if (!annotationIsComplete(annotation)) throw new AppError(markWallMessage);
    return this.repository.saveWall({ ...copyWall(wall), annotation }, property);
  }

  // Saves the marked cells (every cell needs a length and all four corners).
  async saveCells(cells, wall, property) {
    if (cells.length === 0) throw new AppError('Add at least one cell.');
    const names = new Set();
    for (const c of cells) {
      const label = c.label.trim();
      if (!label) throw new AppError('Every cell needs a name.');
      if (names.has(label.toLowerCase())) throw new AppError(`Two cells are called ${label}. Give each cell its own name.`);
      names.add(label.toLowerCase());
      if (!(c.lengthMeters > 0)) throw new AppError('Each cell needs a length greater than 0 m.');
      if (!cellIsMarked(c)) throw new AppError(`Mark all four corners of ${c.label} on the image.`);
    }
    return this.repository.saveWall({ ...copyWall(wall), cells: cells.map((c) => ({ ...copyCell(c), label: c.label.trim() })) }, property);
  }

  // ---- laser grids

  createGrid(name, columns, rows, squareSize, property) {
    return this.saveGridValues('', name, columns, rows, squareSize, property);
  }

  // The server refuses a smaller grid that would leave a linked square or a camera position outside it.
  updateGrid(grid, name, columns, rows, squareSize, property) {
    return this.saveGridValues(grid.id, name, columns, rows, squareSize, property);
  }

  // The server refuses to delete a grid that a wall uses.
  deleteGrid(grid, property) {
    return this.repository.deleteGrid(grid, property);
  }

  async saveGridValues(id, name, columns, rows, squareSize, property) {
    name = name.trim();
    if (!name) throw new AppError('Enter a name for the laser grid.');
    const c = toInt(columns);
    const r = toInt(rows);
    const size = toNumber(squareSize.replace(',', '.'));
    if (c === null || c < 1 || c > 50 || r === null || r < 1 || r > 50 || size === null || size < 0.1 || size > 100) {
      throw new AppError('Columns and rows must be from 1 to 50, and the square size from 0.1 to 100 metres.');
    }
    const existing = await this.repository.grids(property);
    if (existing.some((g) => g.id !== id && g.name.toLowerCase() === name.toLowerCase())) {
      throw new AppError('A laser grid with this name already exists.');
    }
    return this.repository.saveGrid({ id, name, columns: c, rows: r, squareSize: size }, property);
  }

  async assignGrid(gridId, wall, property) {
    const updated = copyWall(wall);
    // A different grid means the old squares no longer apply.
    if (updated.laserGridId !== gridId) {
      updated.cells.forEach((c) => { c.route = []; });
      updated.cameraSquare = null;
    }
    updated.laserGridId = gridId;
    return this.repository.saveWall(updated, property);
  }

  // ---- links

  // Squares of the same grid that other cells (on any wall) already use: "row,column" -> the cell that has it.
  squaresInUse(gridId, exceptCellId, walls, thisWallId) {
    const used = new Map();
    for (const w of walls.filter((x) => x.laserGridId === gridId)) {
      for (const c of w.cells.filter((x) => x.id !== exceptCellId)) {
        for (const s of c.route) used.set(squareKey(s), w.id === thisWallId ? c.label : '•');
      }
    }
    return used;
  }

  async saveRoute(route, cellId, wall, allWalls, property) {
    if (route.length === 0 || !wall.laserGridId) throw new AppError('Tap at least one laser square.');
    const used = this.squaresInUse(wall.laserGridId, cellId, allWalls);
    if (route.some((s) => used.has(squareKey(s)))) {
      throw new AppError('One of these squares is already linked to another cell.');
    }
    const updated = copyWall(wall);
    updated.cells.find((c) => c.id === cellId).route = [...route];
    return this.repository.saveWall(updated, property);
  }

  async clearRoute(cellId, wall, property) {
    const updated = copyWall(wall);
    updated.cells.find((c) => c.id === cellId).route = [];
    return this.repository.saveWall(updated, property);
  }
}
