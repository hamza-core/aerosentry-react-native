// The app's own rules, without any server:  npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bytesToBase64, textToBase64 } from '../src/data/base64.js';
import { network } from '../src/data/networkLayer.js';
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
