import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ActivityIndicator, Card, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';

import { isAdmin } from '../../domain/auth';
import { meters } from '../../domain/perimeter';
import { alertLive } from '../../data/alertLive';
import { ApiLaserRepository, droneStatusText, laserPositionText } from '../../data/apiLaserRepository';
import { EmptyCard, ErrorText, Footnote, ListCard, Row, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { Session } from '../session';

// The live laser grid (same as the web app's Laser grid page). The drone has no GPS: it flies THROUGH the grid and cuts a beam
// each time it crosses one. The backend counts the crossings and works out the drone's cell; the server pushes every change,
// so the picture moves by itself. It only shows what the real lasers see: nothing here can fake a cut.
const repo = new ApiLaserRepository();

export function LaserLiveScreen({ grids }) {
  const property = Session.property;
  const admin = isAdmin(Session.user);
  const [gridId, setGridId] = useState(grids[0]?.id ?? null);
  const [state, setState] = useState(null);
  const [cuts, setCuts] = useState([]);
  const [drones, setDrones] = useState([]);
  const [dronesLoaded, setDronesLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [, setTick] = useState(0);
  const gridRef = useRef(gridId);
  gridRef.current = gridId;

  const loadCuts = useCallback(async () => {
    if (!gridRef.current) return;
    try { setCuts(await repo.cuts(property, gridRef.current)); } catch { /* the next cut tries again */ }
  }, [property]);

  const load = useCallback(async () => {
    if (!gridId) return;
    try {
      const live = await repo.live(property, gridId);
      const list = await repo.drones(property);
      setState(live);
      setDrones(list);
      setDronesLoaded(true);
      setError(null);
      await loadCuts();
    } catch (e) {
      setError(e.message);
    }
  }, [gridId, property, loadCuts]);

  useEffect(() => { setState(null); setCuts([]); load(); }, [load]);

  // pushed by the server: a new laser state, or a drone that moved
  useEffect(() => {
    const stopLaser = alertLive.onLaserState((s) => {
      if (!s || s.gridId !== gridRef.current) return;
      setState(s);
      if (s.cutX.length || s.cutY.length) loadCuts();
    });
    const stopDrone = alertLive.onDroneStatus((d) => {
      if (!d) return;
      setDrones((list) => list.map((old) => (old.droneId === d.droneId ? d : old)));
    });
    const clock = setInterval(() => setTick((n) => n + 1), 1000); // keeps "seen ... s ago" fresh
    return () => { stopLaser(); stopDrone(); clearInterval(clock); };
  }, [loadCuts]);

  if (!grids.length) {
    return (
      <Screen title="Laser grid · live">
        <EmptyCard icon="grid" title="No laser grids yet" message="Add a laser grid in the Perimeter tab, and enter the Device ID of its ESP32 on the web app." />
      </Screen>
    );
  }

  return (
    <Screen title="Laser grid · live" onRefresh={load}>
      {grids.length > 1 ? (
        <SegmentedButtons value={gridId} onValueChange={setGridId} buttons={grids.map((g) => ({ value: g.id, label: g.name }))} style={{ marginVertical: 8 }} />
      ) : null}
      <ErrorText message={error} />
      {!state ? <ActivityIndicator style={{ margin: 30 }} /> : (
        <Panel state={state} drones={drones.filter((d) => d.laserGridId === state.gridId)} dronesLoaded={dronesLoaded}
          cuts={cuts} admin={admin} />
      )}
    </Screen>
  );
}

function Panel({ state, drones, dronesLoaded, cuts, admin }) {
  const theme = useTheme();
  const danger = theme.colors.error;
  const seen = state.lastSeenUtc ? Math.max(0, Math.round((Date.now() - new Date(state.lastSeenUtc).getTime()) / 1000)) : null;
  const lasers = !state.deviceId ? 'No ESP32 linked' : state.online ? 'Lasers online' : 'Lasers offline';
  const lasersColor = !state.deviceId ? theme.colors.onSurfaceVariant : state.online ? theme.status.success : danger;
  const time = (iso) => new Date(iso).toLocaleTimeString();

  return (
    <>
      <SectionHeader>{`${state.gridName} · ${state.columns} × ${state.rows} beams, ${meters(state.squareSizeMeters)} m apart`}</SectionHeader>
      <Card mode="elevated">
        <View style={{ padding: 10, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: lasersColor }} />
            <Text variant="bodyMedium" style={{ color: lasersColor }}>{lasers}</Text>
          </View>
          <LaserGridView state={state} drones={drones} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Legend color="rgba(46,125,50,0.25)" text="Drone home (0,0)" />
            <Legend color={BEAM} text="Beam fine" line />
            <Legend color={CUT} text="Beam cut" line />
            <Legend color={DRONE} text="Drone" />
          </View>
        </View>
      </Card>
      <SectionHeader>Drone position (counted from the lasers)</SectionHeader>
      <ListCard>
        <Row testID="laser-position" title="Drone" value={laserPositionText(state)} />
        <Row title="Middle of that cell" value={`${meters(state.droneXMeters ?? state.squareSizeMeters / 2)} m, ${meters(state.droneYMeters ?? state.squareSizeMeters / 2)} m`} />
        <Row title="Last move" value={state.lastMove ? state.lastMove : '—'} />
        <Row title="Cut X beams" value={state.cutX.length ? state.cutX.map((v) => `x${v}`).join(', ') : 'none'} />
        <Row title="Cut Y beams" value={state.cutY.length ? state.cutY.map((v) => `y${v}`).join(', ') : 'none'} />
        <Row title="ESP32" value={state.deviceId ? `${state.deviceId} · ${seen === null ? 'never seen' : `seen ${seen}s ago`}` : 'not linked'} />
        {drones.map((d) => <Row key={d.droneId} title={d.name} value={`${droneStatusText(d)} · beams ${d.countX},${d.countY}`} />)}
      </ListCard>
      {dronesLoaded && drones.length === 0 ? (
        <Footnote>{admin
          ? 'No drone is on this grid, so no marker follows the beams. Add one on the web app (Drones page) and choose "Real drone".'
          : 'No drone is on this grid. Ask your administrator to add one.'}</Footnote>
      ) : null}

      <SectionHeader>Recent crossings</SectionHeader>
      {cuts.length === 0 ? <EmptyCard icon="grid" title="No crossings yet" message="When the drone crosses a beam it is listed here." /> : (
        <ListCard>
          {cuts.slice(0, 15).map((c) => {
            const beams = [...c.cutX.map((v) => `x${v}`), ...c.cutY.map((v) => `y${v}`)].join(' ');
            return <Row key={c.id} title={c.x === null && c.y === null ? `—  ${beams}` : `Cell (${c.x ?? 0},${c.y ?? 0})  ${beams}`} subtitle={time(c.atUtc)} />;
          })}
        </ListCard>
      )}
    </>
  );
}

function Legend({ color, text, line }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: line ? 16 : 12, height: line ? 3 : 12, borderRadius: line ? 1 : 6, backgroundColor: color }} />
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{text}</Text>
    </View>
  );
}

// ------------------------------------------------------------------------------------------------------------------
// The drawing: the grid seen from above, lasers on the TOP and LEFT edges, receivers opposite.
// Drawing positions run left to right / top to bottom; drone numbers are flipped to match the drone's corner.
const CELL = 64; // drawing units per cell
const PAD = 44; // room for the lasers, receivers and labels
const BEAM = '#FF6B6B';
const CUT = '#D50000';
const CROSSED = '#1E88E5';
const DRONE = '#1565C0';

export function LaserGridView({ state, drones = [] }) {
  const theme = useTheme();
  const cols = state.columns; // X beams; there are cols + 1 cells across
  const rows = state.rows;
  const flipX = state.originCorner === 'TopRight' || state.originCorner === 'BottomRight';
  const flipY = state.originCorner === 'BottomLeft' || state.originCorner === 'BottomRight';
  const beamX = (i) => (flipX ? cols - 1 - i : i); // drawing beam i -> drone beam number
  const beamY = (j) => (flipY ? rows - 1 - j : j);
  const cellX = (c) => (flipX ? cols - c : c); // drawing cell <-> drone cell (works for half-way positions too)
  const cellY = (c) => (flipY ? rows - c : c);
  const bx = (i) => PAD + (i + 1) * CELL; // drawing beam i sits between cell i and cell i + 1
  const by = (j) => PAD + (j + 1) * CELL;

  const groundW = (cols + 1) * CELL;
  const groundH = (rows + 1) * CELL;
  const width = groundW + PAD * 2;
  const height = groundH + PAD * 2;
  const cutX = new Set(state.cutX);
  const cutY = new Set(state.cutY);
  const xs = [...Array(cols).keys()];
  const ys = [...Array(rows).keys()];
  const label = theme.colors.onSurfaceVariant;
  // the beam a flying drone crossed last ("X1"): drawn blue
  const crossed = new Set(drones.filter((d) => (d.status === 'Navigating' || d.status === 'Returning') && d.lastCrossed).map((d) => d.lastCrossed));
  const homeX = PAD + cellX(0) * CELL;
  const homeY = PAD + cellY(0) * CELL;

  return (
    <View style={{ width: '100%', aspectRatio: width / height }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        <Rect x={PAD} y={PAD} width={groundW} height={groundH} rx={6} fill={theme.colors.surfaceVariant} />
        <Rect x={homeX + 3} y={homeY + 3} width={CELL - 6} height={CELL - 6} rx={6} fill="rgba(46,125,50,0.25)" />
        <SvgText x={homeX + CELL / 2} y={homeY + 16} fontSize={9} fontWeight="bold" fill="#2E7D32" textAnchor="middle">HOME 0,0</SvgText>

        {/* the row / column next to the drone's corner: before the first beam, so the lasers cannot find a person there (shaded) */}
        <Rect x={PAD + (flipX ? cols * CELL : 0)} y={PAD} width={CELL} height={groundH} fill="rgba(0,0,0,0.05)" />
        <Rect x={PAD} y={PAD + (flipY ? rows * CELL : 0)} width={groundW} height={CELL} fill="rgba(0,0,0,0.05)" />

        {/* X beams: top edge down */}
        {xs.map((i) => {
          const n = beamX(i);
          const color = cutX.has(n) ? CUT : crossed.has(`X${n}`) ? CROSSED : BEAM;
          return (
            <G key={`bx${i}`}>
              <Line x1={bx(i)} y1={PAD - 10} x2={bx(i)} y2={PAD + groundH + 10} stroke={color} strokeWidth={cutX.has(n) ? 3.5 : 2} />
              <Rect x={bx(i) - 6} y={PAD - 22} width={12} height={12} rx={2} fill="#424242" />
              <Circle cx={bx(i)} cy={PAD + groundH + 16} r={6} fill={cutX.has(n) ? CUT : '#9E9E9E'} />
              <SvgText x={bx(i)} y={PAD - 28} fontSize={11} fontWeight="bold" fill={label} textAnchor="middle">{`x${n}`}</SvgText>
            </G>
          );
        })}

        {/* Y beams: left edge to the right */}
        {ys.map((j) => {
          const n = beamY(j);
          const color = cutY.has(n) ? CUT : crossed.has(`Y${n}`) ? CROSSED : BEAM;
          return (
            <G key={`by${j}`}>
              <Line x1={PAD - 10} y1={by(j)} x2={PAD + groundW + 10} y2={by(j)} stroke={color} strokeWidth={cutY.has(n) ? 3.5 : 2} />
              <Rect x={PAD - 22} y={by(j) - 6} width={12} height={12} rx={2} fill="#424242" />
              <Circle cx={PAD + groundW + 16} cy={by(j)} r={6} fill={cutY.has(n) ? CUT : '#9E9E9E'} />
              <SvgText x={PAD - 30} y={by(j) + 4} fontSize={11} fontWeight="bold" fill={label} textAnchor="end">{`y${n}`}</SvgText>
            </G>
          );
        })}

        {/* beam crossings: small dots */}
        {xs.map((i) => ys.map((j) => <Circle key={`p${i}-${j}`} cx={bx(i)} cy={by(j)} r={3} fill={BEAM} opacity={0.7} />))}

        {/* drones: in the middle of their cell (x, y in cells; whole numbers = the middle of a cell) */}
        {drones.map((d) => {
          const px = PAD + (cellX(d.x) + 0.5) * CELL;
          const py = PAD + (cellY(d.y) + 0.5) * CELL;
          const target = d.status === 'Navigating' && d.targetX !== null && d.targetX !== undefined;
          return (
            <G key={d.droneId}>
              {target ? (
                <Rect x={PAD + cellX(d.targetX) * CELL + 4} y={PAD + cellY(d.targetY) * CELL + 4} width={CELL - 8} height={CELL - 8} rx={6}
                  fill="none" stroke={DRONE} strokeWidth={2} strokeDasharray="5,4" />
              ) : null}
              <Line x1={px - 9} y1={py - 9} x2={px + 9} y2={py + 9} stroke={DRONE} strokeWidth={2.5} />
              <Line x1={px + 9} y1={py - 9} x2={px - 9} y2={py + 9} stroke={DRONE} strokeWidth={2.5} />
              {[[-9, -9], [9, -9], [-9, 9], [9, 9]].map(([rx, ry]) => (
                <Circle key={`${rx}${ry}`} cx={px + rx} cy={py + ry} r={6} fill={DRONE} opacity={d.status === 'Idle' ? 0.45 : 0.8} />
              ))}
              <Circle cx={px} cy={py} r={5} fill={DRONE} />
              <SvgText x={px} y={py + 30} fontSize={10} fontWeight="bold" fill={DRONE} textAnchor="middle">{d.name}</SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
