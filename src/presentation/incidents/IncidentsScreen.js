import { useCallback, useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { Card, Searchbar, SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { alertLive } from '../../data/alertLive';
import { isAdmin } from '../../domain/auth';
import { errorText } from '../../domain/errors';
import { availableActions, IncidentStages, incidentTitle, isActive, locationText } from '../../domain/incident';
import { sameSquare, squareKey } from '../../domain/perimeter';
import { confirm, EmptyCard, ErrorText, Field, Footnote, Icon, ListCard, Row, PrimaryButton, Screen, SecondaryButton, SectionHeader } from '../../ui/components';
import { dateTime, offsetText, timeOnly } from '../../ui/format';
import { useNav } from '../../ui/navigation';
import { SquareGrid } from '../perimeter/SquareGrid';
import { services, Session } from '../session';

export const stageColor = (theme, stage) => ({
  detected: theme.colors.error,
  resolved: theme.status.success,
  falseAlarm: theme.colors.onSurfaceVariant,
  escalated: theme.status.warning,
}[stage]);

const droneMessage = 'Drone control is not available yet: no drone is connected to the server.';

const matches = (i, query) =>
  `${i.id} ${i.wallName} ${i.cellLabel} ${i.cameraName} ${IncidentStages[i.stage].title} ${i.recognized?.name ?? ''}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());

// The Incidents tab: active, history or all, with a search. New alerts arrive by push (the shell reloads).
export function IncidentsScreen({ incidents, loaded, onReload }) {
  const nav = useNav();
  const theme = useTheme();
  const [tab, setTab] = useState('active');
  const [query, setQuery] = useState('');
  const active = incidents.filter(isActive);
  const history = incidents.filter((i) => !isActive(i));
  const shown = (tab === 'active' ? active : tab === 'history' ? history : incidents).filter((i) => matches(i, query));
  const open = async (incident) => {
    await nav.push(IncidentDetailScreen, { incident });
    await onReload();
  };

  return (
    <Screen title="Incidents" back={false} onRefresh={onReload}>
      <SegmentedButtons
        value={tab}
        onValueChange={setTab}
        buttons={[
          { value: 'active', label: `Active ${active.length}` },
          { value: 'history', label: `History ${history.length}` },
          { value: 'all', label: `All ${incidents.length}` },
        ]}
      />
      {incidents.length > 0 ? <Searchbar placeholder="Search incidents" value={query} onChangeText={setQuery} /> : null}
      {loaded && shown.length === 0 ? (
        <EmptyCard
          icon="shield-check-outline"
          title={query ? 'No incident matches' : tab === 'active' ? 'No active incidents' : 'Nothing here yet'}
          message={query ? 'Try another word.' : 'When a person is detected at a watched wall, the alert appears here by itself.'}
        />
      ) : null}
      {shown.filter(isActive).map((i) => (
        <Card key={i.id} mode="contained" style={{ backgroundColor: theme.colors.errorContainer }} onPress={() => open(i)}>
          <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name="alert" size={32} color={theme.colors.onErrorContainer} />
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={{ color: theme.colors.onErrorContainer }}>{incidentTitle(i)}</Text>
              <Text style={{ color: theme.colors.onErrorContainer }}>{i.id} · {locationText(i)}</Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onErrorContainer }}>
                {i.confidence}% · {i.cameraName} · {timeOnly(i.startedAt)}
                {i.status === 'Acknowledged' ? ' · acknowledged' : ''}
              </Text>
            </View>
            <Icon name="chevron-right" color={theme.colors.onErrorContainer} />
          </Card.Content>
        </Card>
      ))}
      {shown.some((i) => !isActive(i)) ? (
        <ListCard>
          {shown.filter((i) => !isActive(i)).map((i) => (
            <Row
              key={i.id}
              title={`${i.id} · ${locationText(i)}`}
              subtitle={`${dateTime(i.startedAt)}${i.closedBy ? ` · ${i.closedBy}` : ''}`}
              value={IncidentStages[i.stage].title}
              valueColor={stageColor(theme, i.stage)}
              onPress={() => open(i)}
            />
          ))}
        </ListCard>
      ) : null}
    </Screen>
  );
}

// One incident: the picture of the moment of the alarm, details, the timeline, and the actions.
export function IncidentDetailScreen({ incident: first }) {
  const nav = useNav();
  const theme = useTheme();
  const [incident, setIncident] = useState(first);
  const [picture, setPicture] = useState(null);
  const [pictureError, setPictureError] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    services.incidents.snapshot(first).then(setPicture).catch((e) => setPictureError(errorText(e)));
  }, [first]);

  // someone else may act on it while we look
  const refresh = useCallback(async () => {
    try {
      const fresh = (await services.incidents.incidents(Session.property)).find((i) => i.id === first.id);
      if (fresh) setIncident(fresh);
    } catch {
      // keep what is shown
    }
  }, [first]);

  useEffect(() => alertLive.subscribe(refresh), [refresh]);

  const act = async (action) => {
    if (action.confirm) {
      const ok = await confirm({ title: action.confirmTitle, message: action.message, action: action.confirm, destructive: action.key === 'escalated' });
      if (!ok) return;
    }
    setBusy(true);
    setError(null);
    try {
      setIncident(await services.incidents.act(incident, action.key, Session.property, note));
      setNote('');
    } catch (e) {
      setError(errorText(e));
      await refresh();
    }
    setBusy(false);
  };

  const i = incident;
  const admin = isAdmin(Session.user);
  const actions = availableActions(i, admin);

  return (
    <Screen title={i.id} onRefresh={refresh}>
      {picture ? (
        <Image
          source={{ uri: picture.uri }}
          style={{ width: '100%', aspectRatio: picture.width && picture.height ? picture.width / picture.height : 4 / 3, borderRadius: 16 }}
          resizeMode="cover"
        />
      ) : (
        <View style={{ height: 170, borderRadius: 16, backgroundColor: theme.status.video, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <Text style={{ color: '#FFFFFF99', textAlign: 'center' }}>{pictureError ?? 'Loading the picture of the alarm...'}</Text>
        </View>
      )}
      <Text variant="headlineSmall">{incidentTitle(i)}</Text>
      {i.recognized ? (
        <Card mode="contained" style={{ backgroundColor: theme.status.warningContainer }}>
          <Card.Content>
            <Text variant="titleSmall">Looks like {i.recognized.name} ({i.recognized.category})</Text>
            <Text variant="bodySmall">
              {i.responseSkipped ? 'No automatic response was sent. ' : ''}A guard must look at the picture and confirm.
            </Text>
          </Card.Content>
        </Card>
      ) : null}
      <ListCard>
        <Row title="Status" value={i.status === 'Acknowledged' ? 'Acknowledged' : IncidentStages[i.stage].title} valueColor={stageColor(theme, i.stage)} dot />
        <Row title="Location" value={locationText(i)} />
        <Row title="Camera" value={i.cameraName} />
        <Row title="Confidence" value={`${i.confidence}%`} />
        <Row title="Started" value={dateTime(i.startedAt)} />
        {i.closedBy ? <Row title="Closed by" value={i.closedBy} /> : null}
        <Row
          title="Laser route"
          value={i.route.length ? i.route.map(squareKey).join(' → ') : 'Not linked'}
          onPress={i.route.length && i.laserGridId ? () => nav.push(MissionScreen, { incident: i }) : undefined}
        />
      </ListCard>
      <SectionHeader>Timeline</SectionHeader>
      <ListCard>
        {i.events.map((event) => (
          <View key={event.id} style={{ flexDirection: 'row', padding: 14, gap: 12 }}>
            <Text variant="labelMedium" style={{ width: 56, color: theme.colors.primary }}>{offsetText(event.time, i.startedAt)}</Text>
            <Text style={{ flex: 1 }}>{event.text}</Text>
          </View>
        ))}
      </ListCard>
      <ErrorText message={error} />
      {actions.length > 0 ? (
        <>
          <SectionHeader>Respond</SectionHeader>
          <Field label="Note (optional)" value={note} onChangeText={setNote} icon="note-text-outline" />
          {actions.map((action) =>
            action.key === 'acknowledge' ? (
              <PrimaryButton key={action.key} title={action.button} icon="eye-check-outline" loading={busy} onPress={() => act(action)} />
            ) : (
              <SecondaryButton key={action.key} title={action.button} destructive={action.key === 'escalated'} disabled={busy} onPress={() => act(action)} />
            ),
          )}
          {!admin ? <Footnote>Only an administrator can escalate an incident to the authorities.</Footnote> : null}
        </>
      ) : null}
      {isActive(i) ? (
        <>
          <SectionHeader>Drone</SectionHeader>
          <SecondaryButton title="Take Manual Control" icon="controller-classic-outline" onPress={() => setError(droneMessage)} />
          <SecondaryButton title="Emergency Land" icon="arrow-collapse-down" destructive onPress={() => setError(droneMessage)} />
          <Footnote>No drone is connected to the server yet, so a detection alerts the guards and sends no drone.</Footnote>
        </>
      ) : null}
    </Screen>
  );
}

// Where the intruder's cell is on the laser grid, and the squares a drone would fly over to reach it.
function MissionScreen({ incident }) {
  const [grid, setGrid] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    services.perimeter.grids(Session.property)
      .then((grids) => setGrid(grids.find((g) => g.id === incident.laserGridId) ?? null))
      .catch((e) => setError(errorText(e)));
  }, [incident]);

  return (
    <Screen title="Mission route">
      <ListCard>
        <Row title="Intruder location" value={locationText(incident)} />
        <Row title="Route" value={`${incident.route.length} squares`} />
      </ListCard>
      <ErrorText message={error} />
      {grid ? (
        <SquareGrid
          grid={grid}
          onTap={() => {}}
          look={(square) => {
            const order = incident.route.findIndex((s) => sameSquare(s, square));
            return { selected: order >= 0, taken: false, text: order >= 0 ? String(order + 1) : '' };
          }}
        />
      ) : null}
      <Footnote>{incident.cellLabel} → {incident.route.map((s) => `(${squareKey(s)})`).join(' → ')}</Footnote>
      <Footnote>This is the route linked to the cell. No drone is flying it: none is connected yet.</Footnote>
    </Screen>
  );
}
