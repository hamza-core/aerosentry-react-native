import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomNavigation } from 'react-native-paper';

import { SirenSound } from '../../data/alarmSound';
import { alertLive } from '../../data/alertLive';
import { IncidentAlarm } from '../../domain/alertWatcher';
import { isAdmin } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { isActive } from '../../domain/incident';
import { setupStatus } from '../../domain/setup';
import { Icon, InTabsContext } from '../../ui/components';
import { Focus, useNav } from '../../ui/navigation';
import { CamerasScreen } from '../cameras/CamerasScreen';
import { DronesScreen } from '../drones/DronesScreen';
import { alarmCentre } from '../incidents/AlarmOverlay';
import { IncidentDetailScreen, IncidentsScreen } from '../incidents/IncidentsScreen';
import { PerimeterScreen } from '../perimeter/PerimeterScreen';
import { services, Session } from '../session';
import { OverviewTab } from './OverviewTab';

const empty = { cameras: [], walls: [], grids: [], drones: [] };

// The tabs of the main app. Admins see the Perimeter tab; guards do not (same as the iOS app).
// The shell loads what several tabs share (cameras, walls, laser grids, drones, incidents) and hands it down.
export function MainShell() {
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(empty);
  const [incidents, setIncidents] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const nav = useNav();
  const [alarm] = useState(() => new IncidentAlarm(new SirenSound()));

  const loadIncidents = useCallback(async () => {
    if (!Session.property) return;
    try {
      const list = await services.incidents.incidents(Session.property);
      setIncidents(list);
      alarm.update(list); // a new one rings; one that somebody handled stops ringing
    } catch {
      // keep what we have; the next push or the 60 s safety net tries again
    }
  }, [alarm]);

  // The pop-up lies above every screen. Tapping it leaves whatever is on top and shows that incident.
  useEffect(() => {
    alarm.closed = false;
    alarmCentre.show(alarm, () => {
      const incident = alarm.shown;
      if (!incident) return;
      alarm.dismiss();
      nav.popToRoot();
      setTab('incidents');
      nav.push(IncidentDetailScreen, { incident }).then(loadIncidents);
    });
    return () => {
      alarm.close();
      alarmCentre.hide(alarm);
    };
  }, [alarm, nav, loadIncidents]);

  const reload = useCallback(async () => {
    const property = Session.property;
    if (!property) return;
    try {
      const cameras = await services.cameras.cameras(property);
      const walls = await services.perimeter.walls(property);
      const grids = await services.perimeter.grids(property);
      const drones = await services.drones.drones(property);
      setData({ cameras, walls, grids, drones });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
    await loadIncidents();
    setLoaded(true);
  }, [loadIncidents]);

  useEffect(() => {
    reload();
    // The server PUSHES alerts (see alertLive): reload the incidents when one arrives.
    const stop = alertLive.subscribe(loadIncidents);
    const safety = setInterval(loadIncidents, 60000);
    return () => {
      stop();
      clearInterval(safety);
    };
  }, [reload, loadIncidents]);

  const admin = isAdmin(Session.user);
  const status = setupStatus({ ...data, droneCount: data.drones.length });
  const active = incidents.find(isActive);

  const tabs = [
    { key: 'overview', title: 'Overview', icon: 'view-dashboard' },
    { key: 'incidents', title: 'Incidents', icon: 'alert', badge: !!active },
    { key: 'cameras', title: 'Cameras', icon: 'cctv' },
    ...(admin ? [{ key: 'perimeter', title: 'Perimeter', icon: 'wall' }] : []),
    { key: 'drones', title: 'Drones', icon: 'quadcopter' },
  ];

  const screen = (key) => {
    switch (key) {
      case 'overview':
        return (
          <OverviewTab
            status={status} loaded={loaded} incidents={incidents} error={error} cameras={data.cameras} walls={data.walls} grids={data.grids}
            onReload={reload} goTo={setTab}
          />
        );
      case 'incidents':
        return <IncidentsScreen incidents={incidents} loaded={loaded} onReload={loadIncidents} />;
      case 'cameras':
        return <CamerasScreen cameras={data.cameras} loaded={loaded} error={error} onReload={reload} />;
      case 'perimeter':
        return <PerimeterScreen {...data} status={status} loaded={loaded} onReload={reload} />;
      default:
        return <DronesScreen drones={data.drones} grids={data.grids} loaded={loaded} onReload={reload} />;
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <InTabsContext.Provider value>
          {tabs.map((t) => (
            <View key={t.key} style={[StyleSheet.absoluteFill, tab !== t.key && { display: 'none' }]}>
              <Focus focused={tab === t.key}>{screen(t.key)}</Focus>
            </View>
          ))}
        </InTabsContext.Provider>
      </View>
      <BottomNavigation.Bar
        navigationState={{ index: Math.max(0, tabs.findIndex((t) => t.key === tab)), routes: tabs }}
        onTabPress={({ route }) => setTab(route.key)}
        renderIcon={({ route, color }) => <Icon name={route.icon} color={color} />}
        getLabelText={({ route }) => route.title}
        getBadge={({ route }) => (route.badge ? true : undefined)}
      />
    </View>
  );
}
