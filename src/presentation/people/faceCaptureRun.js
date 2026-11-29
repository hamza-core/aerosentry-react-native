import { captureIsFinished, FaceCaptureRules, sharpestFaces } from '../../domain/faceCapture';

// PRESENTATION - runs one face capture: take a picture, ask the server about it, keep it if it is good.
// It does not know where the pictures come from (the real camera, or test pictures), so it can be tested without one.
//
//   takePicture()  -> { uri } or null when the camera has no picture yet
//   check(picture) -> { ok, message, box, sharpness }
//   discard(picture)  deletes a picture that is no longer needed (a face picture must not stay on the phone)
//   onLook(look, progress)  after every judged picture; progress goes from 0 to 1
//   stopped()      -> true when the person cancelled
// Returns the chosen pictures, or null when cancelled. Throws when the camera or the server keeps failing.
export async function runFaceCapture({ takePicture, check, discard = () => {}, onLook = () => {}, stopped = () => false, pauseAfterGood = 300, pauseAfterBad = 150, pauseAfterError = 1000 }) {
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const good = [];
  let lastGood = Date.now();
  let failures = 0;
  const dropAll = () => good.forEach((face) => discard(face.picture));

  while (!stopped() && !captureIsFinished(good.length, Date.now() - lastGood)) {
    let picture = null;
    try {
      picture = await takePicture();
      if (!picture) {
        await pause(pauseAfterBad);
        continue;
      }
      const look = await check(picture);
      failures = 0;
      if (look.ok) {
        good.push({ picture, sharpness: look.sharpness, order: good.length });
        lastGood = Date.now();
      } else {
        discard(picture);
      }
      if (!stopped()) onLook(look, good.length / FaceCaptureRules.candidates);
      await pause(look.ok ? pauseAfterGood : pauseAfterBad);
    } catch (e) {
      if (picture) discard(picture);
      if (stopped()) break;
      if (++failures >= 5) {
        dropAll();
        throw e;
      }
      await pause(pauseAfterError);
    }
  }
  if (stopped()) {
    dropAll();
    return null;
  }
  const chosen = sharpestFaces(good);
  good.filter((face) => !chosen.includes(face)).forEach((face) => discard(face.picture));
  return chosen.map((face) => face.picture);
}
