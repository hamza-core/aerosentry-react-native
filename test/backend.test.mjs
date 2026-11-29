// Drives the app's REAL data layer (repositories + services) against the REAL backend. Skipped unless API_BASE is set:
//   API_BASE=http://127.0.0.1:5078 FRAMES_DIR=/path/frames WALL_FILE=/path/wall.json FACES_DIR=/path/faces npm test
// Walls and alarms also need the ML service and a fake phone camera serving /shot.jpg on port 8091;
// enrolling people needs the face service.
import './phone.mjs';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, test } from 'node:test';

import { alertLive } from '../src/data/alertLive.js';
import { network } from '../src/data/networkLayer.js';
import { TokenStore } from '../src/data/tokenStore.js';
import { setupStatus } from '../src/domain/setup.js';
import { availableActions } from '../src/domain/incident.js';
import { wallCellsAreLinked, wallIsMapped } from '../src/domain/perimeter.js';
import { runFaceCapture } from '../src/presentation/people/faceCaptureRun.js';
import { initials, isAuthorized } from '../src/domain/person.js';
import { formFor } from '../src/domain/camera.js';
import { services } from '../src/presentation/session.js';

const { API_BASE, FRAMES_DIR, WALL_FILE, FACES_DIR } = process.env;
const password = 'Passw0rd!x';
const stamp = Date.now() % 1000000;
if (API_BASE) network.serverUrl = API_BASE;

// even when a test fails, close the live connection so the run can end
after(() => alertLive.stop());

const refuses = (work, pattern) => assert.rejects(work, (e) => {
  assert.match(e.message, pattern);
  return true;
});

test('walls, grids, routes, alerts pushed live, guard rules', { skip: !API_BASE || !FRAMES_DIR, timeout: 240000 }, async () => {
  const { auth, properties, guards, cameras, perimeter, incidents, response } = services;
  const adminEmail = `rn${stamp}@example.test`;
  const guardEmail = `rng${stamp}@example.test`;

  let pushes = 0;
  const stopListening = alertLive.subscribe(() => pushes++);
  const waitPush = async (above, seconds) => {
    for (let i = 0; i < seconds * 4 && pushes <= above; i++) await new Promise((r) => setTimeout(r, 250));
    return pushes > above;
  };

  // ---- account, property, camera
  await refuses(auth.signIn(adminEmail, 'wrong-password', 'admin'), /Incorrect email or password/);
  const admin = await auth.createAccount('RN Admin', adminEmail, password, password);
  assert.equal(admin.role, 'admin');
  await refuses(auth.signIn(adminEmail, password, 'guardian'), /Incorrect email or password/);
  const property = await properties.register('Head Office', '12 Test St', '31.5', '74.3', admin);
  const renamed = await properties.update(property, 'Head Office', '14 Test St', '31.5', '74.3', admin);
  assert.equal(renamed.address, '14 Test St');
  const noted = await properties.update(renamed, 'Head Office', '14 Test St', '31.5', '74.3', admin, 'Gate code changes on Mondays');
  assert.equal(noted.note, 'Gate code changes on Mondays');
  assert.equal((await properties.update(noted, 'Head Office', '14 Test St', '31.5', '74.3', admin)).note, noted.note);
  await refuses(properties.update(noted, 'Head Office', 'x', '1', '2', admin, 'n'.repeat(501)), /500 characters/);
  assert.equal((await properties.currentProperty(admin)).id, property.id);
  const form = { source: 'mobileApp', appName: 'IP Webcam', name: 'Gate', ipAddress: '127.0.0.1', port: '8091', streamPath: '/shot.jpg', rtspUrl: '', username: '', password: '' };
  const prepared = await cameras.prepare(form, property);
  assert.equal((await cameras.testStream(prepared)).resolution, '640 × 480'); // the app's own stream test
  const camera = await cameras.save(prepared, property);
  assert.ok(camera.id);
  await refuses(cameras.testStream({ ...prepared, port: 1, streamUrl: 'http://127.0.0.1:1/video' }), /could not reach/);

  // ---- the picture the admin draws on
  const shot = await cameras.snapshot(camera, property);
  assert.deepEqual([shot.width, shot.height], [640, 480]);
  assert.ok(shot.uri.startsWith('data:image/jpeg;base64,/9j/'));

  // ---- wall rules
  const p = (x, y) => ({ x, y });
  // the wall of the test pictures: { top: [[x,y],...], bottom: [...], frameWidth, frameHeight } (several points per edge)
  const saved = JSON.parse(readFileSync(WALL_FILE));
  const edge = (list) => list.map((q) => (Array.isArray(q) ? p(q[0], q[1]) : q));
  const annotation = {
    top: edge(saved.wallTopPoints ?? saved.top), bottom: edge(saved.wallBottomPoints ?? saved.bottom),
    frameWidth: saved.frameWidth, frameHeight: saved.frameHeight,
  };
  await refuses(perimeter.createWall('W', camera.id, null, property), /Mark the wall/);
  await refuses(perimeter.createWall('W', null, annotation, property), /Choose a camera/);
  let wall = await perimeter.createWall('Wall 1', camera.id, annotation, property);
  assert.equal(wall.annotation.frameWidth, annotation.frameWidth);
  assert.deepEqual([wall.annotation.top.length, wall.annotation.bottom.length], [annotation.top.length, annotation.bottom.length]);
  await refuses(perimeter.createWall('wall 1', camera.id, annotation, property), /already exists/);

  const cell = (label, x0, x1) => ({ id: label, label, lengthMeters: 10, corners: [p(x0, 0.5), p(x0, 0.9), p(x1, 0.5), p(x1, 0.9)], route: [] });
  wall = await perimeter.saveCells([cell('A1', 0.05, 0.45), cell('A2', 0.55, 0.95)], wall, property);
  assert.deepEqual(wall.cells.map((c) => c.label), ['A1', 'A2']);
  assert.deepEqual(wall.cells[0].corners[1], p(0.05, 0.9)); // bottom-left comes back in the right place
  const grid = await perimeter.createGrid('G1', '5', '4', '2,5', property);
  assert.deepEqual([grid.columns, grid.rows, grid.squareSize], [5, 4, 2.5]);
  await refuses(perimeter.createGrid('g1', '5', '4', '2', property), /already exists/);
  wall = await perimeter.assignGrid(grid.id, wall, property);
  assert.equal(wallIsMapped(wall), false);
  const s = (row, column) => ({ row, column });
  wall = await perimeter.saveRoute([s(0, 0), s(0, 1)], wall.cells[0].id, wall, await perimeter.walls(property), property);
  wall = await perimeter.saveRoute([s(0, 2)], wall.cells[1].id, wall, await perimeter.walls(property), property);
  assert.equal(wallCellsAreLinked(wall), true);
  assert.equal(wallIsMapped(wall), false); // the camera position is still missing
  assert.deepEqual(wall.cells[0].route, [s(0, 0), s(0, 1)]);
  await refuses(perimeter.saveRoute([s(0, 1)], wall.cells[1].id, wall, await perimeter.walls(property), property), /already linked/);
  let check = await perimeter.validate(wall, property);
  assert.equal(check.ready, false);
  assert.ok(check.problems.length > 0); // the camera position is still missing
  await refuses(perimeter.setCameraSquare(s(9, 9), wall, property), /outside the laser grid/);
  wall = await perimeter.setCameraSquare(s(3, 2), wall, property);
  assert.deepEqual(wall.cameraSquare, s(3, 2));
  assert.equal(wallIsMapped(wall), true);
  check = await perimeter.validate(wall, property);
  assert.deepEqual(check, { ready: true, problems: [] });
  await refuses(perimeter.saveCells(wall.cells.map((c) => ({ ...c, label: 'A1' })), wall, property), /Two cells/);
  wall = await perimeter.saveCells(wall.cells.map((c, i) => ({ ...c, label: i === 0 ? 'Left gate' : c.label })), wall, property);
  assert.deepEqual(wall.cells.map((c) => c.label), ['Left gate', 'A2']);
  assert.deepEqual(wall.cells[0].route, [s(0, 0), s(0, 1)]); // a renamed cell keeps its route
  wall = await perimeter.rename(wall, 'North wall', property);
  assert.deepEqual(wall.cameraSquare, s(3, 2)); // other edits keep the camera position
  // ---- editing and deleting a laser grid
  const spare = await perimeter.createGrid('Spare', '3', '3', '2', property);
  const bigger = await perimeter.updateGrid(spare, 'Spare B', '40', '4', '2,5', property);
  assert.deepEqual([bigger.id, bigger.name, bigger.columns, bigger.rows, bigger.squareSize], [spare.id, 'Spare B', 40, 4, 2.5]);
  await refuses(perimeter.updateGrid(bigger, 'g1', '3', '3', '2', property), /already exists/);
  await refuses(perimeter.updateGrid(grid, grid.name, '1', '1', '2', property), /outside the smaller grid/);
  await refuses(perimeter.deleteGrid(grid, property), /used by a wall/);
  await perimeter.deleteGrid(bigger, property);
  assert.deepEqual((await perimeter.grids(property)).map((g) => g.name), ['G1']);
  await refuses(cameras.remove(camera, property), /wall/i); // a camera that a wall uses cannot be deleted
  // ---- editing the camera
  const edited = await cameras.update(camera, { ...formFor(camera), name: 'Main gate' }, property);
  assert.deepEqual([edited.id, edited.name, edited.streamUrl], [camera.id, 'Main gate', camera.streamUrl]);
  await refuses(cameras.update(edited, { ...formFor(edited), port: '0' }, property), /Port/);
  const model = await response.modelStatus();
  assert.equal(model.available, true);
  const status = setupStatus({ cameras: await cameras.cameras(property), walls: await perimeter.walls(property), grids: await perimeter.grids(property) });
  assert.deepEqual(status.missingForResponse, []);

  // ---- automatic response = start watching, then a real alarm from the real ML service
  await response.activate(status, 50, property);
  assert.equal((await perimeter.walls(property))[0].detectionEnabled, true);
  assert.ok(await waitPush(0, 10), 'the live connection opened');
  const before = pushes;
  let alarm = false;
  for (const frame of JSON.parse(readFileSync(`${FRAMES_DIR}/index.json`))) {
    const bytes = readFileSync(`${FRAMES_DIR}/f_${String(frame.i).padStart(5, '0')}.jpg`);
    const ack = await network.upload('/detection/send-frame', { propertyId: property.id, wallId: wall.id },
      { frameIndex: String(frame.i), timestampSeconds: String(frame.t) },
      [{ field: 'frame', name: 'f.jpg', blob: new Blob([bytes], { type: 'image/jpeg' }) }]);
    if (ack.alarmRaised) {
      alarm = true;
      break;
    }
  }
  assert.ok(alarm, 'the ML service raised an alarm');
  assert.ok(await waitPush(before, 15), 'the server PUSHED the alert');
  let list = await incidents.incidents(property);
  assert.equal(list.length, 1);
  const incident = list[0];
  assert.ok(incident.id.startsWith('INC-') && incident.wallName === 'North wall' && incident.confidence > 0);
  assert.equal(incident.status, 'New');
  assert.ok(['Left gate', 'A2'].includes(incident.cellLabel) && incident.route.length > 0);
  assert.ok((await incidents.snapshot(incident)).uri.startsWith('data:image/jpeg;base64,/9j/'));
  await response.deactivate(property);
  assert.equal((await perimeter.walls(property))[0].detectionEnabled, false);

  // ---- a guard: reads, cannot escalate, can mark a false alarm
  const added = await guards.add('Bilal Ahmed', guardEmail, password, admin, '+92 300 1111111');
  assert.deepEqual((await guards.assignments([property]))[added.id], [property.id]);
  await guards.setAssigned(added.id, property.id, false);
  assert.equal((await guards.assignments([property]))[added.id], undefined);
  await guards.setAssigned(added.id, property.id, true);
  await guards.setSuspended(true, added.id);
  assert.equal((await guards.guards(admin))[0].isSuspended, true);
  await guards.setSuspended(false, added.id);
  await auth.signOut();
  assert.equal(TokenStore.get(), null);
  const guard = await auth.signIn(guardEmail, password, 'guardian');
  list = await incidents.incidents(property);
  assert.equal(list[0].id, incident.id);
  assert.equal((await properties.currentProperty(guard)).address, ''); // the address is hidden from guards
  await refuses(incidents.act(list[0], 'escalated', property), /administrator/);
  const acknowledged = await incidents.act(list[0], 'acknowledge', property);
  assert.deepEqual([acknowledged.status, acknowledged.stage], ['Acknowledged', 'detected']);
  assert.deepEqual(availableActions(acknowledged, false).map((a) => a.key), ['resolved', 'authorized', 'falseAlarm']);
  const guardPushes = pushes;
  const closed = await incidents.act(acknowledged, 'falseAlarm', property, 'a cat');
  assert.equal(closed.stage, 'falseAlarm');
  assert.equal(closed.closedBy, 'Bilal Ahmed');
  assert.match(closed.events.at(-1).text, /false alarm: a cat/);
  assert.ok(await waitPush(guardPushes, 10), 'the status change was pushed too');
  await refuses(incidents.act(closed, 'resolved', property), /already closed/);
  assert.deepEqual(availableActions(closed, true), []);
  await refuses(perimeter.deleteWall(wall, property), /permission/); // guards cannot change a wall

  // ---- clean up
  await auth.signOut();
  await auth.signIn(adminEmail, password, 'admin');
  await perimeter.deleteWall(wall, property);
  await cameras.remove(camera, property);
  assert.equal((await cameras.cameras(property)).length, 0);
  await guards.remove(added.id);
  await properties.delete(property, admin);
  await auth.signOut();
  stopListening();
});

test('capture a face, enroll, edit, access on/off, remove', { skip: !API_BASE || !FACES_DIR, timeout: 400000 }, async () => {
  const { auth, properties, people } = services;
  const admin = await auth.createAccount('RN People', `rnp${stamp}@example.test`, password, password);
  const property = await properties.register('Head Office', 'x', '1', '2', admin);
  // test pictures instead of the camera, fed to the same capture loop and the real face service
  const files = readdirSync(FACES_DIR).filter((f) => f.endsWith('.jpg')).sort().map((f) => `${FACES_DIR}/${f}`);
  assert.ok(files.length > 0);
  let next = 0;
  let judged = 0;
  const takePicture = () => {
    const path = files[next++ % files.length];
    return { uri: path, blob: new Blob([readFileSync(path)], { type: 'image/jpeg' }) };
  };
  const faces = await runFaceCapture({
    takePicture, check: async (picture) => { judged++; return people.checkFace(picture, property); },
    stopped: () => judged > 200, pauseAfterGood: 0, pauseAfterBad: 0,
  });
  assert.equal(faces?.length, 30, `30 pictures chosen (judged ${judged})`);
  const form = { name: 'Alia', phone: '', category: 'Resident', validUntil: '', note: '' };

  await refuses(people.enroll({ ...form, name: '' }, faces, property), /Enter the person's name/);
  await refuses(people.enroll({ ...form, phone: 'abc' }, faces, property), /valid phone/);
  await refuses(people.enroll(form, null, property), /Capture the face/);

  const alia = await people.enroll(form, faces, property);
  assert.ok(alia.id && isAuthorized(alia) && alia.category === 'Resident' && initials(alia.name) === 'A');
  assert.equal((await people.people(property))[0].name, 'Alia');
  assert.equal(alia.photoAngles.length, 30); // captured pictures are kept as Frame01 ... Frame30
  const first = [...alia.photoAngles].sort()[0];
  assert.equal(first, 'Frame01');
  assert.ok((await people.photo(alia, first, property)).uri.startsWith('data:image/jpeg;base64,/9j/'));
  await refuses(people.enroll({ ...form, name: 'Alia again' }, faces, property), /already enrolled/);

  for (const category of ['Visitor', 'Guard', 'Other']) {
    assert.equal((await people.edit(alia, { ...form, category }, property)).category, category);
  }
  const edited = await people.edit(alia, { name: 'Alia B', phone: '+92 300 1234567', category: 'Other', validUntil: '31/12/2030', note: 'Gate shift' }, property);
  assert.deepEqual([edited.name, edited.category, edited.phone, edited.note], ['Alia B', 'Other', '+92 300 1234567', 'Gate shift']);
  assert.deepEqual(edited.validUntil, new Date(2031, 0, 1)); // valid through the END of 31/12/2030
  const off = await people.setEnabled(false, edited, property);
  assert.equal(isAuthorized(off), false);
  const on = await people.setEnabled(true, off, property);
  assert.ok(on.isEnabled && on.name === 'Alia B' && on.phone === '+92 300 1234567');
  await people.delete(on, property);
  assert.equal((await people.people(property)).length, 0);

  await properties.delete(property, admin);
  await auth.signOut();
});
