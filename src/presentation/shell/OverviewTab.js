import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Appbar, Card, ProgressBar, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { alertLive } from '../../data/alertLive';
import { isAdmin, UserRoles } from '../../domain/auth';
import { IncidentStages, incidentTitle, isActive, locationText } from '../../domain/incident';
import { meters, wallLength } from '../../domain/perimeter';
import { SetupSteps } from '../../domain/setup';
import { EmptyCard, ErrorText, Footnote, Icon, ListCard, Row, Screen, SectionHeader } from '../../ui/components';
import { dateTime } from '../../ui/format';
import { useNav } from '../../ui/navigation';
import { CameraTile } from '../cameras/CameraViews';
import { IncidentDetailScreen, stageColor } from '../incidents/IncidentsScreen';
import { WallDetailScreen } from '../perimeter/WallScreens';
import { Session } from '../session';
import { ResponseScreen } from '../settings/ResponseScreen';
import { SettingsScreen } from '../settings/SettingsScreen';

const liveText = { live: 'Live', connecting: 'Connecting', offline: 'Offline' };

// A small summary tile on the dashboard.
function Stat({ icon, label, value, hint, color, onPress }) {
  const theme = useTheme();
  return (
    <Card mode="elevated" style={{ flex: 1 }}>
      <TouchableRipple onPress={onPress} borderless style={{ borderRadius: 12 }}>
        <View style={{ padding: 14, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name={icon} size={20} color={color ?? theme.colors.primary} />
            <Text variant="labelLarge" style={{ flex: 1 }} numberOfLines={1}>{label}</Text>
          </View>
          <Text variant="headlineSmall" style={color ? { color } : undefined}>{value}</Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }} numberOfLines={1}>{hint}</Text>
        </View>
      </TouchableRipple>
    </Card>
  );
}

// The dashboard: the property, an active alarm, summary tiles, live cameras, recent incidents, walls and setup.
export function OverviewTab({ status, incidents, error, cameras, walls, onReload, goTo }) {
  const nav = useNav();
  const theme = useTheme();
  const [live, setLive] = useState(alertLive.state);
  useEffect(() => alertLive.onState(setLive), []);

  const property = Session.property;
  const user = Session.user;
  if (!property || !user) return null;
  const admin = isAdmin(user);

  const openCount = incidents.filter(isActive).length;
  const active = incidents.find(isActive);
  const watching = walls.filter((w) => w.detectionEnabled).length;
  const armed = status.done.automaticResponse;
  const ready = SetupSteps.every((s) => s.key === 'drone' || status.done[s.key]);

  // one big picture, then up to four more, two per row
  const small = cameras.slice(1, 5);
  const pairs = [];
  for (let i = 0; i < small.length; i += 2) pairs.push(small.slice(i, i + 2));

  const open = async (screen, props) => {
    await nav.push(screen, props);
    await onReload();
  };
  const openStep = (key) => {
    if (key === 'camera') return goTo('cameras');
    if (key === 'drone') return goTo('drones');
    if (key === 'automaticResponse') return open(ResponseScreen);
    return goTo('perimeter');
  };

  return (
    <Screen
      title="Overview"
      back={false}
      onRefresh={onReload}
      actions={
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 4 }} accessibilityLabel={`Alert connection: ${liveText[live]}`}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: live === 'live' ? theme.status.success : theme.status.warning }} />
            <Text variant="labelMedium">{liveText[live]}</Text>
          </View>
          <Appbar.Action icon="cog-outline" accessibilityLabel="Settings" onPress={() => open(SettingsScreen)} />
        </>
      }
    >
      <Card mode="contained" style={{ backgroundColor: theme.colors.primaryContainer }}>
        <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Icon name="home-city" size={32} color={theme.colors.onPrimaryContainer} />
          <View style={{ flex: 1 }}>
            <Text variant="titleLarge" style={{ color: theme.colors.onPrimaryContainer }}>{property.name}</Text>
            {property.address ? <Text style={{ color: theme.colors.onPrimaryContainer }}>{property.address}</Text> : null}
            <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
              {user.name} · {UserRoles[user.role].title} · {armed ? 'System armed and watching' : status.missingForResponse.length === 0 ? 'Ready to arm' : 'Setup in progress'}
            </Text>
          </View>
        </Card.Content>
      </Card>

      {active ? (
        <Card mode="contained" style={{ backgroundColor: theme.colors.errorContainer }}>
          <TouchableRipple onPress={() => open(IncidentDetailScreen, { incident: active })} borderless style={{ borderRadius: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
              <Icon name="alert" color={theme.colors.onErrorContainer} />
              <Text variant="titleSmall" style={{ flex: 1, color: theme.colors.onErrorContainer }}>
                {incidentTitle(active)} · {locationText(active)} · Respond now
              </Text>
              <Icon name="chevron-right" color={theme.colors.onErrorContainer} />
            </View>
          </TouchableRipple>
        </Card>
      ) : null}
      <ErrorText message={error} />

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat icon="alert" label="Open incidents" value={openCount} hint={openCount ? 'Need a guard' : 'All clear'} color={openCount ? theme.colors.error : undefined} onPress={() => goTo('incidents')} />
        <Stat icon="cctv" label="Cameras" value={cameras.length} hint={cameras.length ? 'Configured' : 'None yet'} onPress={() => goTo('cameras')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat icon="wall" label="Walls watched" value={`${watching} / ${walls.length}`} hint={armed ? 'Response on' : 'Response is off'} color={armed ? theme.status.success : undefined} onPress={admin ? () => goTo('perimeter') : undefined} />
        <Stat icon="shield-check-outline" label="System" value={ready ? 'Ready' : 'Setup'} hint={`${status.doneCount} of ${SetupSteps.length} done`} color={ready ? theme.status.success : theme.status.warning} onPress={admin ? () => open(ResponseScreen) : undefined} />
      </View>

      <SectionHeader>{cameras.length ? `Live cameras · ${cameras.length}` : 'Live cameras'}</SectionHeader>
      {cameras.length === 0 ? (
        <EmptyCard icon="cctv" title="No cameras yet" message="Add a camera in the Cameras tab and its live picture appears here." />
      ) : (
        <>
          <CameraTile camera={cameras[0]} aspect={3 / 2} onClosed={onReload} />
          {pairs.map((pair) => (
            <View key={pair[0].id} style={{ flexDirection: 'row', gap: 12 }}>
              {pair.map((camera) => (
                <View key={camera.id} style={{ flex: 1 }}>
                  <CameraTile camera={camera} compact onClosed={onReload} />
                </View>
              ))}
              {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
          {cameras.length > 5 ? <Footnote>{cameras.length - 5} more cameras are in the Cameras tab.</Footnote> : null}
        </>
      )}

      {incidents.length > 0 ? (
        <>
          <SectionHeader>Recent incidents</SectionHeader>
          <ListCard>
            {incidents.slice(0, 5).map((i) => (
              <Row
                key={i.id}
                title={`${i.id} · ${locationText(i)}`}
                subtitle={`${dateTime(i.startedAt)} · ${i.confidence}%`}
                value={IncidentStages[i.stage].title}
                valueColor={stageColor(theme, i.stage)}
                onPress={() => open(IncidentDetailScreen, { incident: i })}
              />
            ))}
          </ListCard>
        </>
      ) : null}

      {ready && walls.length > 0 ? (
        <>
          <SectionHeader>Protected walls</SectionHeader>
          <ListCard>
            {walls.map((w) => (
              <Row
                key={w.id}
                title={w.name}
                subtitle={`${w.cells.length} cells · ${meters(wallLength(w))} m`}
                value={w.detectionEnabled ? 'Watching' : 'Not watching'}
                valueColor={w.detectionEnabled ? theme.status.success : theme.status.warning}
                dot
                onPress={admin ? () => open(WallDetailScreen, { wallId: w.id }) : undefined}
              />
            ))}
          </ListCard>
        </>
      ) : null}

      <SectionHeader>Setup · {status.doneCount} of {SetupSteps.length} done</SectionHeader>
      <ProgressBar progress={status.doneCount / SetupSteps.length} style={{ height: 8, borderRadius: 4 }} />
      <ListCard>
        {SetupSteps.map((step) => (
          <Row
            key={step.key}
            title={step.title}
            value={status.valueText(step)}
            valueColor={status.done[step.key] ? theme.status.success : theme.status.warning}
            dot
            onPress={!admin && step.key !== 'camera' ? undefined : () => openStep(step.key)}
          />
        ))}
      </ListCard>
      <Footnote>The drone step uses demo drones kept on this phone: the server has no drone feature yet, and it is not needed to start watching.</Footnote>
    </Screen>
  );
}
