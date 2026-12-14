import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { getBuildingOverview, getFloors, PropertyApiError } from '../services/propertiesApi';
import { watchPropertyChanges } from '../services/propertySync';
import type { BuildingOverview, Floor } from '../types/properties';

type Snapshot = { buildingId: string; overview: BuildingOverview | null; floors: Floor[] };
type Flight = { promise: Promise<Snapshot | undefined> };

async function readFloors(buildingId: string, matrix: boolean): Promise<Snapshot> {
  if (!matrix) return { buildingId, overview: null, floors: await getFloors(buildingId) };
  const overview = await getBuildingOverview(buildingId);
  if (overview?.buildingId !== buildingId) throw new Error('Tòa nhà không khớp.');
  const floors = overview.floors.map(floor => ({
    buildingId, id: floor.floorId, name: floor.floorName, level: floor.floorLevel,
    version: floor.version, createdAt: floor.createdAt, updatedAt: floor.updatedAt,
    roomCount: floor.rooms.length,
  }));
  return { buildingId, overview, floors };
}

export function useBuildingFloorSync(buildingId: string, matrix: boolean, onSessionExpired: () => void,
  onExternalChange: () => void) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [failedId, setFailedId] = useState('');
  const [checking, setChecking] = useState(false);
  const flight = useRef<Flight | null>(null);
  const refresh = useCallback((force = false) => {
    if (!buildingId) return Promise.resolve(undefined);
    if (!force && flight.current) return flight.current.promise;
    const pending: Flight = { promise: Promise.resolve(undefined) };
    flight.current = pending;
    pending.promise = readFloors(buildingId, matrix).then(result => {
      if (flight.current !== pending) return undefined;
      setSnapshot(result);
      setFailedId('');
      return result;
    }).catch((error: unknown) => {
      if (flight.current !== pending) return undefined;
      setFailedId(buildingId);
      if (error instanceof PropertyApiError && error.status === 401) onSessionExpired();
      return undefined;
    }).finally(() => {
      if (flight.current === pending) {
        flight.current = null;
        setChecking(false);
      }
    });
    return pending.promise;
  }, [buildingId, matrix, onSessionExpired]);

  const revalidate = useEffectEvent(() => {
    setChecking(Boolean(buildingId));
    void refresh(true);
    onExternalChange();
  });
  useEffect(() => {
    void refresh();
    let timer: number | undefined;
    const schedule = () => {
      if (document.visibilityState === 'hidden') return;
      window.clearTimeout(timer);
      timer = window.setTimeout(revalidate, 80);
    };
    const unsubscribe = watchPropertyChanges(id => {
      if (!matrix || !id || id === buildingId) schedule();
    });
    window.addEventListener('focus', schedule);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      flight.current = null;
      window.clearTimeout(timer);
      unsubscribe?.();
      window.removeEventListener('focus', schedule);
      window.removeEventListener('online', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [buildingId, matrix, refresh]);

  const current = snapshot?.buildingId === buildingId && Boolean(snapshot.overview) === matrix ? snapshot : undefined;
  const failed = Boolean(buildingId) && failedId === buildingId;
  return {
    floors: current?.floors ?? [], overview: current?.overview ?? null,
    loading: Boolean(buildingId) && !current && !failed, failed, checking, refresh,
    verify: () => { setChecking(true); return refresh(); },
  };
}
