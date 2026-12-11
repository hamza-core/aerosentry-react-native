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

// The live laser grid (same as the web app's Laser grid page): which beams are cut right now, the cell someone is in,
// and where each drone is. The server pushes every change, so the picture moves by itself.
// Admins can test without the lasers: tap a cell to put a person there, tap a beam to cut / restore only that beam.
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
  const [busy, setBusy] = useState(false);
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

  const simulate = async (cutX, cutY) => {
    if (busy) return;
    setBusy(true);
    try {
      setState(await repo.simulate(property, gridId, cutX, cutY));
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  // a person in cell (x, y) = X beam x and Y beam y are cut
  const pickCell = (x, y) => simulate([x], [y]);
  // cut or restore ONE beam, keeping the others as they are
  const pickBeam = (axis, n) => {
    const flip = (list) => (list.includes(n) ? list.filter((v) => v !== n) : [...list, n]);
    simulate(axis === 'X' ? flip(state.cutX) : state.cutX, axis === 'Y' ? flip(state.cutY) : state.cutY);
  };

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
          cuts={cuts} admin={admin} busy={busy} onPickCell={pickCell} onPickBeam={pickBeam} onClear={() => simulate([], [])} />
      )}
    </Screen>
  );
}

function Panel({ state, drones, dronesLoaded, cuts, admin, busy, onPickCell, onPickBeam, onClear }) {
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
          <LaserGridView state={state} drones={drones} onPickCell={admin ? onPickCell : undefined} onPickBeam={admin ? onPickBeam : undefined} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Legend color="rgba(46,125,50,0.25)" text="Drone home (0,0)" />
            <Legend color={BEAM} text="Beam fine" line />
            <Legend color={CUT} text="Beam cut" line />
            <Legend color={CUT} text="Someone here" />
          </View>
        </View>
      </Card>
      {admin ? (
        <>
          <Footnote>Test without the lasers: tap a cell to put a person there (it cuts the two beams on that cell's far edges), or tap one beam to cut / restore only that beam.</Footnote>
          <SecondaryButton title={busy ? 'Working…' : 'Clear all beams'} onPress={onClear} disabled={busy} />
        </>
      ) : null}

      <SectionHeader>Position</SectionHeader>
      <ListCard>
        <Row testID="laser-position" title="Intruder" value={laserPositionText(state)} valueColor={state.points.length ? danger : undefined} />
        {state.points.map((p) => (
          <Row key={`${p.x},${p.y}`} title={`Cell (${p.x},${p.y}) middle`} value={`${meters(p.xMeters)} m, ${meters(p.yMeters)} m`} />
        ))}
        <Row title="Cut X beams" value={state.cutX.length ? state.cutX.map((v) => `x${v}`).join(', ') : 'none'} />
        <Row title="Cut Y beams" value={state.cutY.length ? state.cutY.map((v) => `y${v}`).join(', ') : 'none'} />
        <Row title="ESP32" value={state.deviceId ? `${state.deviceId} · ${seen === null ? 'never seen' : `seen ${seen}s ago`}` : 'not linked'} />
        <Row title="Source" value={state.simulated ? 'Simulated' : 'Lasers'} />
        {drones.map((d) => <Row key={d.droneId} title={d.name} value={`${droneStatusText(d)} · beams ${d.countX},${d.countY}`} />)}
      </ListCard>
      {dronesLoaded && drones.length === 0 ? (
        <Footnote>{admin
          ? 'No drone flies over this grid, so nothing is sent when someone is found. Add one on the web app (Drones page).'
          : 'No drone flies over this grid. Ask your administrator to add one.'}</Footnote>
      ) : null}

      <SectionHeader>Recent cuts</SectionHeader>
      {cuts.length === 0 ? <EmptyCard icon="grid" title="No cuts yet" message="When someone crosses a beam it is listed here." /> : (
        <ListCard>
          {cuts.slice(0, 15).map((c) => {
            const beams = [...c.cutX.map((v) => `x${v}`), ...c.cutY.map((v) => `y${v}`)].join(' ');
            return <Row key={c.id} title={c.x === null ? `—  ${beams}` : `Cell (${c.x},${c.y})  ${beams}`} subtitle={`${time(c.atUtc)}${c.simulated ? ' · simulated' : ''}`} />;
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

export function LaserGridView({ state, drones = [], onPickCell, onPickBeam }) {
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

        {/* cells: tap = a person there (not the last row / column: no beam beyond it, the lasers cannot find anyone) */}
        {[...Array(cols + 1).keys()].map((c) => [...Array(rows + 1).keys()].map((r) => {
          const x = cellX(c);
          const y = cellY(r);
          const allowed = onPickCell && x < cols && y < rows;
          return (
            <Rect key={`c${c}-${r}`} x={PAD + c * CELL} y={PAD + r * CELL} width={CELL} height={CELL}
              fill={allowed ? 'rgba(0,0,0,0.001)' : (x >= cols || y >= rows ? 'rgba(0,0,0,0.05)' : 'transparent')}
              stroke="rgba(127,127,127,0.12)" strokeWidth={1}
              onPress={allowed ? () => onPickCell(x, y) : undefined} />
          );
        }))}

        {/* X beams: top edge down */}
        {xs.map((i) => {
          const n = beamX(i);
          const color = cutX.has(n) ? CUT : crossed.has(`X${n}`) ? CROSSED : BEAM;
          return (
            <G key={`bx${i}`}>
              <Line x1={bx(i)} y1={PAD - 10} x2={bx(i)} y2={PAD + groundH + 10} stroke={color} strokeWidth={cutX.has(n) ? 3.5 : 2} />
              {onPickBeam ? <Line x1={bx(i)} y1={PAD - 30} x2={bx(i)} y2={PAD + groundH + 22} stroke="rgba(0,0,0,0.001)" strokeWidth={18} onPress={() => onPickBeam('X', n)} /> : null}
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
              {onPickBeam ? <Line x1={PAD - 40} y1={by(j)} x2={PAD + groundW + 22} y2={by(j)} stroke="rgba(0,0,0,0.001)" strokeWidth={18} onPress={() => onPickBeam('Y', n)} /> : null}
              <Rect x={PAD - 22} y={by(j) - 6} width={12} height={12} rx={2} fill="#424242" />
              <Circle cx={PAD + groundW + 16} cy={by(j)} r={6} fill={cutY.has(n) ? CUT : '#9E9E9E'} />
              <SvgText x={PAD - 30} y={by(j) + 4} fontSize={11} fontWeight="bold" fill={label} textAnchor="end">{`y${n}`}</SvgText>
            </G>
          );
        })}

        {/* beam crossings: small dots */}
        {xs.map((i) => ys.map((j) => <Circle key={`p${i}-${j}`} cx={bx(i)} cy={by(j)} r={3} fill={BEAM} opacity={0.7} />))}

        {/* someone found: a red dot in the middle of their cell */}
        {state.points.map((p) => {
          const px = PAD + (cellX(p.x) + 0.5) * CELL;
          const py = PAD + (cellY(p.y) + 0.5) * CELL;
          return (
            <G key={`hit${p.x}-${p.y}`}>
              <Circle cx={px} cy={py} r={17} fill={CUT} opacity={0.2} />
              <Circle cx={px} cy={py} r={10} fill={CUT} />
              <SvgText x={px} y={py - 20} fontSize={11} fontWeight="bold" fill={CUT} textAnchor="middle">{`(${p.x},${p.y})`}</SvgText>
            </G>
          );
        })}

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
