// DOMAIN - capturing a face for an authorized person (the same rules as the web and iOS apps).
//
// The screen only tells the person how to move their head. Behind it: a picture counts when the server sees exactly ONE
// face that is big enough; up to `candidates` good pictures are taken and the `target` sharpest are kept.
// None of those numbers is shown to the person.
export const FaceCaptureRules = {
  target: 30, // what the server needs
  candidates: 45, // take more than that, so there is a choice
  enoughAfterMs: 12000, // with `target` pictures, stop when no new good one arrives for this long
};

// The head turns are SMALL on purpose: the server checks that every picture shows the same face.
// We trust the person to follow; the head angle is not measured.
export const faceInstructions = [
  'Look straight at the camera',
  'Turn your head a little to the left',
  'Turn your head a little to the right',
  'Lift your chin a little',
  'Lower your chin a little',
];

// `done` = how far the capture is, from 0 to 1.
export const faceInstruction = (done) =>
  faceInstructions[Math.min(faceInstructions.length - 1, Math.max(0, Math.floor(done * faceInstructions.length)))];

export const captureIsFinished = (good, msSinceLastGood) =>
  good >= FaceCaptureRules.candidates || (good >= FaceCaptureRules.target && msSinceLastGood > FaceCaptureRules.enoughAfterMs);

// The `target` sharpest pictures, back in the order they were taken. faces: [{ picture, sharpness, order }]
export const sharpestFaces = (faces) =>
  [...faces].sort((a, b) => b.sharpness - a.sharpness).slice(0, FaceCaptureRules.target).sort((a, b) => a.order - b.order);
