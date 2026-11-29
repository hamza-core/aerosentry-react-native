// The page the low-delay player runs (the same page as in the Flutter app).
export function lowDelayPage(url) {
  // written as a JSON string, so no character in the address can change the script
  const quoted = JSON.stringify(url).replace(/</g, '\\u003c');
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:cover}</style>
<video id="v" muted autoplay playsinline></video>
<script>
const URL_ = ${quoted}, el = document.getElementById('v');
const tell = (m) => window.ReactNativeWebView.postMessage(m); // the channel back to the app
let pc = null, answered = false, shown = false, frames = 0, still = 0, retry = null;
function again() { tell('noVideo'); close(); clearTimeout(retry); retry = setTimeout(start, 3000); }
function close() { if (pc) pc.close(); pc = null; el.srcObject = null; }
async function start() {
  close(); answered = false; frames = 0; still = 0;
  if (!window.RTCPeerConnection) return tell('unusable');
  const mine = new RTCPeerConnection(); pc = mine;
  try {
    mine.addTransceiver('video', { direction: 'recvonly' });
    mine.ontrack = (e) => { el.srcObject = e.streams[0]; el.play().catch(() => {}); };
    await mine.setLocalDescription(await mine.createOffer());
    await new Promise((done) => { if (mine.iceGatheringState === 'complete') return done();
      mine.addEventListener('icegatheringstatechange', () => mine.iceGatheringState === 'complete' && done()); setTimeout(done, 1000); });
    const reply = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: mine.localDescription.sdp });
    if (pc !== mine) return;
    if (!reply.ok) { const why = await reply.text(); return /codec/i.test(why) ? tell('unusable') : again(); }
    await mine.setRemoteDescription({ type: 'answer', sdp: await reply.text() });
    answered = true;
  } catch (e) { if (pc === mine) tell('unusable'); }
}
setInterval(async () => {
  if (!pc || !answered) return;
  const current = pc; let decoded = 0;
  (await current.getStats()).forEach((s) => { if (s.type === 'inbound-rtp' && s.kind === 'video') decoded = s.framesDecoded || 0; });
  if (pc !== current) return;
  if (decoded > frames) { frames = decoded; still = 0; shown = true; tell('live'); }
  else if (++still >= 10) { if (!shown && current.connectionState !== 'connected') tell('unusable'); else again(); }
}, 1000);
start();
</script>
`;
}
