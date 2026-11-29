// The app's own rules, without any server:  npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bytesToBase64, textToBase64 } from '../src/data/base64.js';
import { network } from '../src/data/networkLayer.js';
import { frameCutter } from '../src/data/mjpegFrames.js';
import { parseTime } from '../src/data/apiErrors.js';
import { lowDelayAddress, reachable } from '../src/data/mediaServerAddress.js';
import { IncidentAlarm } from '../src/domain/alertWatcher.js';
import { captureIsFinished, faceInstruction, faceInstructions } from '../src/domain/faceCapture.js';
import { wallCellsAreLinked, wallIsMapped, wallStatusText } from '../src/domain/perimeter.js';
import { annotationOf, canFinishTop, drawingIsReady, emptyDrawing, finishTop, movePoint, tapPoint, undoPoint, wallOutline } from '../src/domain/wallDrawing.js';
import { lowDelayPage } from '../src/presentation/cameras/lowDelayPage.js';
import { runFaceCapture } from '../src/presentation/people/faceCaptureRun.js';
import { CameraService } from '../src/domain/camera.js';
import { DroneService } from '../src/domain/drone.js';
import { parseValidUntil } from '../src/domain/person.js';
import { setupStatus, SetupSteps } from '../src/domain/setup.js';
import { jpegSize } from '../src/data/streamProbe.js';
import { LocalDroneRepository } from '../src/data/localDroneRepository.js';

const form = { source: 'mobileApp', appName: 'IP Webcam', name: 'Gate', ipAddress: '192.168.1.5', port: '8080', streamPath: 'h264.sdp', rtspUrl: '', username: '', password: '' };

test('camera form', async () => {
  const cameras = new CameraService({ cameras: async () => [{ name: 'Door' }] });
  const camera = await cameras.prepare(form, {});
  assert.equal(camera.streamUrl, 'rtsp://192.168.1.5:8080/h264.sdp');
  assert.equal((await cameras.prepare({ ...form, streamPath: '/video' }, {})).streamUrl, 'http://192.168.1.5:8080/video');
  const rtsp = await cameras.prepare({ ...form, source: 'rtsp', rtspUrl: 'rtsp://admin:pw@10.0.0.2/stream1' }, {});
  assert.deepEqual([rtsp.host, rtsp.port], ['10.0.0.2', 554]);
  await assert.rejects(cameras.prepare({ ...form, ipAddress: '1.2.3' }, {}), /valid IP/);
  await assert.rejects(cameras.prepare({ ...form, port: '80x' }, {}), /Port/);
  await assert.rejects(cameras.prepare({ ...form, name: 'door' }, {}), /already exists/);
});

test('expiry date', () => {
  assert.equal(parseValidUntil(''), null);
  assert.deepEqual(parseValidUntil('31/12/2030'), new Date(2031, 0, 1));
  assert.throws(() => parseValidUntil('31/02/2030'), /day\/month\/year/);
  assert.throws(() => parseValidUntil('01/01/2000'), /future/);
});

test('demo drones are kept, checked and removed', async () => {
  const drones = new DroneService(new LocalDroneRepository());
  const property = { id: 'p1' };
  const grids = [{ id: 'g', rows: 4, columns: 5 }];
  const input = { editingId: null, name: 'Drone 1', model: 'Quad', telemetry: '10.0.0.9:14550', laserGridId: 'g', homeCell: { row: 3, column: 4 } };
  await assert.rejects(drones.prepare({ ...input, telemetry: 'x' }, grids, property), /host:port/);
  await assert.rejects(drones.prepare({ ...input, homeCell: { row: 4, column: 0 } }, grids, property), /docked/);
  const drone = await drones.prepare(input, grids, property);
  await assert.rejects(drones.check({ ...drone, telemetryAddress: '10.0.0.99:1' }), /could not reach/);
  const saved = await drones.save(drone, await drones.check(drone), property);
  assert.equal(saved.batteryPercent, 92);
  assert.equal((await drones.drones(property)).length, 1);
  await assert.rejects(drones.prepare(input, grids, property), /already exists/);
  await drones.delete(saved, property);
  assert.equal((await drones.drones(property)).length, 0);
});

test('setup checklist', () => {
  const status = setupStatus({ cameras: [{}], walls: [], grids: [] });
  assert.equal(status.doneCount, 1);
  assert.equal(status.valueText(SetupSteps[0]), '1 configured');
  assert.deepEqual(status.missingForResponse, ['wall calibration', 'laser grid', 'laser-grid mapping']);
});

test('helpers', () => {
  for (const length of [0, 1, 2, 3, 20000]) {
    const bytes = Uint8Array.from({ length }, (_, i) => (i * 31) % 256);
    assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString('base64'));
  }
  assert.equal(textToBase64('admin:pässword'), Buffer.from('admin:pässword').toString('base64'));
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 1, 224, 2, 128, 3, 0, 0, 0, 0]);
  assert.deepEqual(jpegSize(jpeg), { height: 480, width: 640 });
  assert.equal(network.checkServerUrl('http://192.168.0.5:5080/'), null);
  assert.notEqual(network.checkServerUrl('192.168.0.5:5080'), null);
});

test('wall drawing with several points', () => {
  const q = (x, y) => ({ x, y });
  let d = emptyDrawing();
  d = tapPoint(d, q(0.9, 0.2));
  assert.equal(canFinishTop(d), false);
  assert.equal(finishTop(d), d);
  d = finishTop(tapPoint(d, q(0.1, 0.2)));
  d = tapPoint(tapPoint(tapPoint(d, q(0.1, 0.6)), q(0.5, 0.7)), q(0.9, 0.6));
  assert.ok(drawingIsReady(d));
  const a = annotationOf(d, 640, 480);
  assert.deepEqual(a.top, [q(0.1, 0.2), q(0.9, 0.2)]); // two points are stored left to right
  assert.equal(a.bottom.length, 3);
  assert.deepEqual(wallOutline([q(0, 0), q(1, 0)], [q(0, 1), q(1, 1)]), [q(0, 0), q(1, 0), q(1, 1), q(0, 1)]);
  assert.deepEqual(movePoint(d, 'bottom', 1, q(0.5, 0.8)).bottom[1], q(0.5, 0.8));
  for (let i = 0; i < 200; i++) d = tapPoint(d, q(0.5, 0.5));
  assert.equal(d.bottom.length, 100);
  let back = emptyDrawing();
  back = undoPoint(finishTop(tapPoint(tapPoint(back, q(0, 0)), q(1, 0))));
  assert.equal(back.current, 'top');
});

test('a wall is mapped only with the camera position', () => {
  const wall = { laserGridId: 'g', cameraSquare: null, cells: [{ route: [{ row: 0, column: 0 }], corners: [1, 2, 3, 4] }] };
  assert.ok(wallCellsAreLinked(wall));
  assert.equal(wallIsMapped(wall), false);
  assert.equal(wallStatusText(wall), 'No camera position');
  assert.equal(wallStatusText({ ...wall, cameraSquare: { row: 1, column: 1 } }), 'Mapped');
});

test('face capture keeps the sharpest pictures and only gives instructions', async () => {
  assert.equal(faceInstruction(0), 'Look straight at the camera');
  assert.equal(faceInstruction(1), 'Lower your chin a little');
  assert.ok(!faceInstructions.join(' ').match(/[0-9]/));
  assert.equal(captureIsFinished(30, 1000), false);
  assert.ok(captureIsFinished(30, 13000) && captureIsFinished(45, 0));
  let n = 0;
  const dropped = [];
  const faces = await runFaceCapture({
    takePicture: () => ({ uri: `p${n++}` }),
    check: async (picture) => ({ ok: Number(picture.uri.slice(1)) % 5 !== 0, sharpness: Number(picture.uri.slice(1)) }),
    discard: (picture) => dropped.push(picture.uri), pauseAfterGood: 0, pauseAfterBad: 0,
  });
  assert.equal(faces.length, 30);
  assert.equal(dropped.length, n - 30); // every picture that is not kept is deleted from the phone
  assert.equal(faces.at(-1).uri, `p${n - 1}`);
  // cancelled: nothing is returned and nothing is left behind
  let taken = 0;
  const gone = [];
  assert.equal(await runFaceCapture({ takePicture: () => ({ uri: `c${taken++}` }), check: async () => ({ ok: true, sharpness: 1 }), discard: (x) => gone.push(x), stopped: () => taken >= 3, pauseAfterGood: 0 }), null);
  assert.equal(gone.length, 3);
  // a server that keeps failing stops the capture with its message
  await assert.rejects(runFaceCapture({ takePicture: () => ({ uri: 'x' }), check: async () => { throw new Error('down'); }, pauseAfterError: 0 }), /down/);
});

test('the media server address as seen from the phone', () => {
  const url = 'http://localhost:8888/cam-ab/index.m3u8';
  assert.equal(reachable(url, 'http://192.168.0.20:5078'), 'http://192.168.0.20:8888/cam-ab/index.m3u8');
  assert.equal(lowDelayAddress(url, 'http://192.168.0.20:5078'), 'http://192.168.0.20:8889/cam-ab/whep');
  assert.equal(reachable('http://10.0.0.5:8888/x', 'http://192.168.0.20:5078'), 'http://10.0.0.5:8888/x');
  assert.equal(lowDelayAddress('', 'http://a:1'), null);
  assert.ok(lowDelayPage('http://h:8889/cam-1/whep</script>').includes('\\u003c/script>'));
});

test('the alarm rings once for a new alert and stops when it is handled', () => {
  let ringing = false;
  let starts = 0;
  const alarm = new IncidentAlarm({ start: () => { ringing = true; starts++; }, stop: () => { ringing = false; } });
  const alert = (id, status = 'New', stage = 'detected') => ({ id, status, stage });
  alarm.update([alert('A')]); // what is there when the app opens is not new
  assert.equal(ringing, false);
  alarm.update([alert('B'), alert('A')]);
  assert.ok(ringing && alarm.shown.id === 'B');
  alarm.update([alert('B'), alert('A')]);
  assert.equal(starts, 1);
  alarm.update([alert('B', 'Acknowledged'), alert('A')]);
  assert.ok(!ringing && alarm.shown === null);
  alarm.update([alert('C'), alert('B', 'Acknowledged')]);
  alarm.dismiss();
  assert.ok(!ringing);
  alarm.update([alert('C'), alert('B', 'Acknowledged')]);
  assert.equal(starts, 2);
  alarm.update([alert('D'), alert('C')]);
  alarm.update([alert('D', 'Closed', 'resolved'), alert('C')]);
  assert.ok(!ringing);
  alarm.close();
  alarm.update([alert('E')]);
  assert.ok(!ringing);
});

test('server times are UTC, with or without the Z', () => {
  const expected = Date.UTC(2026, 10, 28, 20, 26, 6, 160);
  assert.equal(parseTime('2026-11-28T20:26:06.160891').getTime(), expected);
  assert.equal(parseTime('2026-11-28T20:26:06.1608915Z').getTime(), expected);
  assert.equal(parseTime('2026-11-29T01:26:06.160+05:00').getTime(), expected);
});

test('pictures are cut out of a picture stream, however it arrives', () => {
  const jpeg = (n) => [0xff, 0xd8, n, n, n, 0xff, 0xd9];
  const text = [...'--frame\r\n\r\n'].map((c) => c.charCodeAt(0));
  const stream = Uint8Array.from([...text, ...jpeg(1), ...text, ...jpeg(2), ...text, ...jpeg(3)]);
  for (const size of [1, 2, 3, 5, 11, stream.length]) {
    const cut = frameCutter();
    const got = [];
    for (let i = 0; i < stream.length; i += size) {
      const frame = cut(stream.slice(i, i + size));
      if (frame) got.push([...frame]);
    }
    assert.deepEqual(got.at(-1), jpeg(3), `pieces of ${size}`);
    assert.ok(got.every((f) => f.length === 7 && f[0] === 0xff && f.at(-1) === 0xd9), `pieces of ${size}`);
    if (size < 7) assert.equal(got.length, 3);
  }
});
