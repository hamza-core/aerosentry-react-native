// The steps. A program on the computer listens: "NEED ..." lines make it create or acknowledge alerts, and for
// "SHOT name" it takes a screenshot. Run it with the host script kept outside the project.
import { createElement } from 'react';

import { alarmCentre } from '../src/presentation/incidents/AlarmOverlay';
import { FaceCaptureScreen } from '../src/presentation/people/FaceCaptureScreen';
import { services, Session } from '../src/presentation/session';
import { faceInstructions } from '../src/domain/faceCapture';
import { makeScreen } from './screen';

const host = process.env.EXPO_PUBLIC_E2E_HOST;
const email = process.env.EXPO_PUBLIC_E2E_EMAIL;
const password = process.env.EXPO_PUBLIC_E2E_PASSWORD;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (line) => fetch(`${host}/say`, { method: 'POST', body: line }).catch(() => {});

export function run(app) {
  const ui = makeScreen(app);
  const until = async (ready, what, seconds = 25) => {
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      if (ready()) return;
      await sleep(150);
    }
    throw new Error(`waiting for ${what}. On screen: ${ui.texts().slice(-60).join(' | ')}`);
  };
  const expect = (value, what) => { if (!value) throw new Error(what); };
  const see = (wanted, what = String(wanted), seconds) => until(() => ui.has(wanted), what, seconds);
  const tap = async (wanted, seconds) => { await until(() => ui.canPress(wanted), `a button "${wanted}"`, seconds); ui.press(wanted); await sleep(700); };
  const tapId = async (id) => { await until(() => ui.idTargets(id).length > 0, `the button ${id}`); ui.pressId(id); await sleep(700); };
  const type = async (label, text) => { await until(() => !!ui.field(label), `the field "${label}"`); ui.field(label).onChangeText(text); await sleep(150); };
  const back = async () => { await until(() => ui.labelled('Back').length > 0, 'a Back button'); ui.pressLabel('Back'); await sleep(900); };
  const answer = async (button) => {
    await until(() => ui.dialogs.length > 0, `the dialog with "${button}"`);
    const dialog = ui.dialogs.shift();
    const chosen = dialog.buttons.find((b) => b.text === button);
    expect(chosen, `dialog "${dialog.title}" has no "${button}"`);
    chosen.onPress?.();
    await sleep(700);
  };
  const shot = async (name) => { await sleep(2000); await say(`SHOT ${name}`); await sleep(2000); };
  const ok = (what) => say(`ok   ${what}`);
  const point = async (x, y) => { await until(() => !!ui.withProps('onTap', 'handles'), 'the picture'); ui.withProps('onTap', 'handles').onTap({ x, y }); await sleep(250); };
  const switchProps = () => ui.idTargets('response-switch', 'onValueChange')[0];
  const switchValue = () => ui.all((p) => p.testID === 'response-switch' && p.value !== undefined)[0]?.memoizedProps.value;

  const steps = async () => {
    await see('Starting system', 'the splash screen', 10);
    await see('Sign In', 'the sign-in screen', 20);
    await type('Email', email);
    await type('Password', password);
    await tap('Sign In');
    await see('Login successful', 'the welcome screen', 40);
    await see(/^Flutter Yard/, 'the overview', 40);
    await see(/Setup required/, 'the setup header', 30);
    await see(/of 5 steps complete/);
    await see(/^Continue: /);
    await ok('splash, welcome, and the iOS-style overview with the next setup step');
    await shot('overview');

    // add a camera, step by step
    await tap('Cameras');
    await tap('Add');
    await tap('Mobile camera');
    await type('Name', 'Gate phone');
    await type('IP address', '127.0.0.1');
    await type('Port', '1');
    await type('Stream path', '/h264.sdp');
    await tap('Test Stream');
    await see('Camera connection failed', 'the failed test', 30);
    await tap('Edit Settings');
    await type('Port', '8654');
    await tap('Test Stream');
    await see('Connection successful', 'the successful test', 30);
    await shot('streamtest');
    await tap('Save Camera');
    await see('Camera saved', 'the saved screen', 30);
    await tap('Done');
    await see('Gate phone', 'the new camera in the list', 30);
    await ok('add camera: choose source, form, failed test, edit, successful test, saved');

    // low-delay video from the flashing fake phone
    const started = Date.now();
    await tap('Flash phone');
    const waiting = () => ui.byId('video-waiting').length > 0;
    const lowDelay = () => !!ui.withProps('onUnusable', 'url');
    await until(() => lowDelay() && !waiting(), 'low-delay video', 45);
    const first = ((Date.now() - started) / 1000).toFixed(1);
    await sleep(20000);
    expect(lowDelay(), 'it fell back to the delayed player');
    expect(!waiting(), 'the video stopped');
    await ok(`low-delay video is live after ${first} s and still live 20 s later`);
    await shot('video');

    await tap('Edit Camera');
    await type('Name', 'Flash phone 2');
    await tap('Save Changes');
    await see('Flash phone 2', 'the new name', 30);
    await ok('camera edited through the screens');
    await back();

    // draw a wall with more than two points per edge
    await tap('Perimeter');
    await tap('Add Wall');
    await type('Name', 'Drawn wall');
    await tap('Still cam');
    await tap('Next: Annotate Wall');
    await see(/Tap along the TOP edge/, 'the camera picture', 40);
    await point(0.1, 0.45);
    await point(0.5, 0.38);
    await point(0.9, 0.45);
    await tap('Top Edge Done');
    await point(0.1, 0.8);
    await point(0.5, 0.86);
    await point(0.9, 0.8);
    await shot('wall');
    await tap('Save Wall & Mark Cells');
    await see('Add Cell', 'the cell editor', 30);
    const saved = (await services.perimeter.walls(Session.property)).find((w) => w.name === 'Drawn wall');
    expect(saved.annotation.top.length === 3 && saved.annotation.bottom.length === 3, 'the server does not have 3 points per edge');
    await ok('wall drawn with three points on each edge and saved');
    await tap('Add Cell');
    await point(0.2, 0.5);
    await point(0.2, 0.75);
    await point(0.8, 0.5);
    await point(0.8, 0.75);
    await tap('Save Cells');
    await see('Next: Add Laser Grid', 'the cells summary', 30);
    await shot('cells');
    await tap('Next: Add Laser Grid');
    await see('Physical size', 'the grid screen');
    await shot('grid');
    await tap('Save Grid');
    await answer('Add Grid');
    await see('Each wall has its own camera, calibration, laser grid and cell links. Tap a wall to view or edit it.', 'back on the Perimeter tab', 40);
    await ok('cells saved, summary shown, laser grid added with a preview and a confirmation');

    await tapId('wall-Drawn wall');
    await see('Configuration', 'the wall screen', 30);
    await shot('walldetail');
    await tap('Cell links');
    await see('Wall to map', 'the mapping screen', 30);
    await tapId('cam-0-2');
    await sleep(1500);
    await tap(/^A1 · /);
    await tapId('sq-2-0');
    await tap('Save Link');
    await see('Validate Links', 'the validate button', 30);
    await shot('mapping');
    await tap('Validate Links');
    await see('Valid', 'validation says Valid');
    await shot('validation');
    await tap('Done');
    await ok('mapping on one screen with the wall picture, then validation says Valid');
    await back();
    await tap('Check if Ready');
    await see('This wall is ready', 'the server check', 30);
    await ok('Check if Ready: the server says the wall is ready');
    await back();

    // laser grid: a grid in use cannot be deleted; a spare one is added, edited and deleted
    await tapId('grid-Laser Grid 1');
    await see('Edit Laser Grid', 'the grid editor');
    await see(/^Used by Drawn wall/, 'the in-use note', 20);
    expect(!ui.canPress('Delete Grid'), 'a grid in use offers Delete');
    await back();
    await tap('Add Laser Grid');
    await type('Name', 'Spare grid');
    await tap('Save Grid');
    await answer('Add Grid');
    await tapId('grid-Spare grid');
    await type('Name', 'Spare renamed');
    await type('Columns', '40');
    await tap('Save Changes');
    await until(() => ui.byId('grid-Spare renamed').length > 0, 'the new name in the list', 30);
    await tapId('grid-Spare renamed');
    await shot('editgrid');
    await tap('Delete Grid');
    await answer('Delete');
    await until(() => ui.byId('grid-Spare renamed').length === 0 && ui.byId('grid-Laser Grid 1').length > 0, 'the grid to be gone', 30);
    await ok('laser grid: in use cannot be deleted; a spare one is added, edited and deleted');

    // automatic response: asks first, turns on, the overview becomes "armed", turns off
    await tap('Automatic response');
    await until(() => !!switchProps(), 'the response switch');
    await tap('Activate Automatic Response', 40);
    await answer('Activate');
    await until(() => switchValue() === true, 'detection to turn on', 40);
    await shot('response');
    await back();
    await tap('Overview');
    await see(/System armed · monitoring/, 'the armed header', 40);
    await see('Protected walls');
    await shot('armed');
    await tapId('step-automaticResponse');
    await until(() => !!switchProps(), 'the response switch');
    switchProps().onValueChange(false);
    await until(() => switchValue() === false, 'detection to turn off', 40);
    await back();
    await ok('detection: confirm, on (overview shows the armed system), off');

    // settings, a guard, the properties screens
    await tap('Settings');
    await see('Version 1.0 · Autonomous perimeter response');
    await shot('settings');
    await tap('Guard Management');
    const guard = `g${Date.now() % 1000000}@example.test`;
    await type('Name', 'Bilal Guard');
    await type('Email', guard);
    await type('Password', 'Passw0rd!x');
    await tap('Add Guard');
    await tap('Bilal Guard', 30);
    await tap('Suspend Guard');
    await answer('Suspend');
    await see('Re-activate Guard', 'suspended', 20);
    await shot('guard');
    await tap('Remove Guard');
    await answer('Remove');
    await see('Guards · 0', 'the guard to be gone', 20);
    await ok('guard: added, details, suspended, removed');
    await back();
    await tap('Flutter Yard');
    await tap('Edit');
    await tapId('property-Flutter Yard');
    await see('Delete Property');
    await ok('properties: edit mode opens the property with Save and Delete');
    await back();
    await back();
    await back();

    // the alarm, with Settings covering the main screen
    const banner = () => ui.byId('alarm-banner').length > 0;
    await tap('Settings');
    await sleep(3000);
    expect(!banner(), 'a pop-up without a new alert');
    await say('NEED ALERT');
    await until(banner, 'the alarm pop-up', 120);
    await sleep(3000);
    const sound = alarmCentre.alarm.sound;
    const a = sound.player?.currentTime;
    await sleep(600);
    const b = sound.player?.currentTime;
    await say(`siren position ${a} -> ${b}`);
    expect(sound.playing && a !== undefined && a !== b, 'the siren is not playing');
    await ok('new alert: pop-up over Settings, and the siren player is running');
    const code = alarmCentre.alarm.shown.id;
    await say('SHOT alarm');
    await sleep(2500);
    await tapId('alarm-open');
    await see('Timeline', 'the incident', 30);
    await see(code, 'the incident number');
    expect(!banner() && !sound.playing, 'the alarm did not stop');
    await ok(`tapping it opens ${code} and silences the alarm`);
    await shot('incident');
    await see('Camera now', 'the live section');
    await until(() => ui.byId('preview-waiting').length > 0, 'the waiting state');
    await see(/No live picture/, 'the reason when nothing is coming', 30);
    await say('NEED PREVIEW');
    await until(() => ui.byId('preview-live').length > 0, 'the live preview', 40);
    await ok('Camera now: says why when there is no picture, then shows the live preview');
    await shot('preview');
    await say('STOP PREVIEW');
    await until(() => ui.byId('preview-waiting').length > 0, 'the preview to stop', 40);
    await ok('when the pictures stop, the old picture is taken away');

    await tap('I am on it');
    await see('Acknowledged', 'acknowledged', 30);
    await ok('acknowledged on screen');
    await tap('Authorized person');
    await answer('Confirm');
    await see('Closed by', 'closed', 30);
    await ok('confirmed as an authorized person on screen');
    await back();

    // handled elsewhere, and the X button
    await say('NEED ALERT');
    await until(banner, 'a second pop-up', 120);
    await sleep(1000);
    await say('NEED ACK');
    await until(() => !banner(), 'the pop-up to go away', 25);
    expect(!sound.playing, 'the siren is still playing');
    await ok('acknowledged on another device: the alarm stops by itself');
    await say('NEED ALERT');
    await until(banner, 'a third pop-up', 120);
    ui.pressLabel('Dismiss and silence');
    await sleep(800);
    expect(!banner() && !sound.playing, 'X did not stop the alarm');
    await ok('X hides the pop-up and stops the siren');

    // face capture: the real screen from Enroll Person (the simulator has no camera) ...
    await tap('Overview');
    await tap('Settings');
    await tap('Authorized People');
    await tap('Enroll Person');
    await tap('Capture face');
    await see('Face the camera');
    await sleep(5000);
    await say(`simulator camera screen offers Start: ${ui.canPress('Start')}`);
    await shot('nocamera');
    await tap('Cancel');
    await ok('face capture screen opens from Enroll Person and Cancel closes it');

    // ... and the same screen with test pictures in place of the camera, judged by the REAL face service.
    // Each picture is its own copy, because the app deletes face pictures after use.
    const folder = process.env.EXPO_PUBLIC_E2E_FACES;
    let n = 0;
    const result = ui.navigator().push(FaceCaptureScreen, {
      property: Session.property,
      takeTestPicture: () => ({ uri: `file://${folder}/${String(n++).padStart(3, '0')}.jpg`, width: 0, height: 0 }),
    });
    let faces;
    let finished = false;
    result.then((value) => { faces = value; finished = true; });
    await tap('Start');
    const told = [];
    const forbidden = /Captured|sharp|\b30\b|\b45\b/i;
    let pictured = false;
    const end = Date.now() + 150000;
    while (!finished && Date.now() < end) {
      const on = ui.texts();
      on.filter((t) => faceInstructions.includes(t) && told.at(-1) !== t).forEach((t) => told.push(t));
      expect(!on.some((t) => forbidden.test(t)), `the screen shows a number: ${on.join(' | ')}`);
      if (!pictured && told.length >= 2) { pictured = true; await say('SHOT face'); }
      await sleep(200);
    }
    expect(finished && faces?.length === 30, `capture ended with ${faces?.length} pictures after ${n} taken`);
    expect(told.join() === faceInstructions.join(), `instructions were: ${told.join(' / ')}`);
    await say(`pictures taken ${n}, kept ${faces.length}`);
    await ok('face capture: five instructions, no numbers, ends with the chosen pictures (real face service)');
    await say(`KEPT ${faces.map((f) => f.uri.slice(-7)).join(',')}`);
    await say('DONE');
  };

  setTimeout(() => steps().catch((e) => say(`FAILED ${e?.message ?? e}`).then(() => say('DONE'))), 100);
}
