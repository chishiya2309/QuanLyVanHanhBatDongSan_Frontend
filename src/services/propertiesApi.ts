import { AuthApiError, clearCsrfCache, getCsrfToken } from './authApi';
import { connectionMessage, connectionMessages, isOffline, isRequestTimeout } from './connectionErrors';
import { publishPropertyChange } from './propertySync';
import { authenticatedFetch } from './sessionClient';
import type {
  Area,
  CreateAreaInput,
  UpdateAreaInput,
  Building,
  CreateBuildingInput,
  UpdateBuildingInput,
  ChangeBuildingAreaInput,
  Floor,
  CreateFloorInput,
  UpdateFloorInput,
  Room,
  RoomDetail,
  RoomSearchItem,
  BuildingOverview,
  CreateRoomInput,
  UpdateRoomInput,
  RoomHistory,
  RoomFilterParams,
} from '../types/properties';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');

export class PropertyApiError extends Error {
  status: number;
  readonly outcomeUnknown: boolean;
  readonly code?: string;
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {},
              outcomeUnknown = false, code?: string) {
    super(message);
    this.code = code;
    this.name = 'PropertyApiError';
    this.status = status;
    this.outcomeUnknown = outcomeUnknown;
    this.fieldErrors = fieldErrors;
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const status = response.status;
    let message = 'Đã có lỗi xảy ra. Vui lòng thử lại';
    const fieldErrors: Record<string, string> = {};

    if (json && typeof json === 'object') {
      if (typeof json.message === 'string') {
        message = json.message;
      }
      if (json.fieldErrors && typeof json.fieldErrors === 'object') {
        for (const [k, v] of Object.entries(json.fieldErrors)) {
          if (typeof v === 'string') fieldErrors[k] = v;
        }
      }
    }

    if (status === 401) {
      message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại';
    } else if (status === 403 && /csrf/i.test(message)) {
      clearCsrfCache();
      throw new PropertyApiError(status, connectionMessages.verification);
    } else if (status === 502 || status === 503 || status === 504) {
      throw new PropertyApiError(status, connectionMessages.unavailable);
    }

    throw new PropertyApiError(status, message, fieldErrors, false, typeof json?.code === 'string' ? json.code : undefined);
  }

  if (json && typeof json === 'object' && 'data' in json) {
    return json.data as T;
  }
  return json as unknown as T;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await authenticatedFetch(
      `${API_BASE_URL}${path}`,
      {
        signal: AbortSignal.timeout(30000),
        ...options,
        credentials: 'include',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...options.headers,
        },
      },
      { trackNavigation: false }
    );
    return await handleResponse<T>(response);
  } catch (error) {
    if (error instanceof PropertyApiError) throw error;
    if (error instanceof AuthApiError) {
      throw new PropertyApiError(
        error.status,
        error.status === 401
          ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại'
          : error.message
      );
    }
    if (error instanceof TypeError || isRequestTimeout(error)) {
      const writing = Boolean(options.method && options.method !== 'GET');
      throw new PropertyApiError(0, writing ? connectionMessages.unconfirmed : connectionMessage(), {}, writing);
    }
    throw error;
  }
}

async function mutate<T>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  if (isOffline()) throw new PropertyApiError(0, connectionMessages.offline);
  let headerName: string;
  let token: string;

  try {
    const csrf = await getCsrfToken(AbortSignal.timeout(15000));
    headerName = csrf.headerName;
    token = csrf.token;
  } catch (error) {
    if (error instanceof AuthApiError && error.status === 401) {
      throw new PropertyApiError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại');
    }
    clearCsrfCache();
    const status = error instanceof AuthApiError ? error.status : 0;
    if (isOffline() || isRequestTimeout(error) || (error instanceof AuthApiError && error.code === 'NETWORK_ERROR')) {
      throw new PropertyApiError(0, connectionMessage());
    }
    if (status >= 500) throw new PropertyApiError(503, connectionMessages.unavailable);
    throw new PropertyApiError(status, connectionMessages.verification);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    [headerName]: token,
  };

  const options: RequestInit = {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };

  const result = await request<T>(path, options);
  publishPropertyChange(path, method);
  return result;
}

// ==========================================
// UC10: Quản lý khu vực (Area Management)
// ==========================================
export async function getAreas(): Promise<Area[]> {
  return request<Area[]>('/areas');
}

export async function createArea(input: CreateAreaInput): Promise<Area> {
  return mutate<Area>('/areas', 'POST', input);
}

export async function updateArea(id: string, input: UpdateAreaInput): Promise<Area> {
  return mutate<Area>(`/areas/${encodeURIComponent(id)}`, 'PUT', input);
}

export async function deactivateArea(id: string): Promise<void> {
  return mutate<void>(`/areas/${encodeURIComponent(id)}/deactivate`, 'PATCH');
}

export async function activateArea(id: string): Promise<void> {
  return mutate<void>(`/areas/${encodeURIComponent(id)}/activate`, 'PATCH');
}

// ==========================================
// UC11 & UC12: Quản lý tòa nhà (Building Management)
// ==========================================
export async function getActiveAreas(): Promise<Area[]> {
  return request<Area[]>('/buildings/active-areas');
}

export async function getBuildings(): Promise<Building[]> {
  return request<Building[]>('/buildings');
}

export async function getBuilding(id: string): Promise<Building> {
  return request<Building>(`/buildings/${encodeURIComponent(id)}`);
}

export async function createBuilding(input: CreateBuildingInput): Promise<Building> {
  return mutate<Building>('/buildings', 'POST', input);
}

export async function updateBuilding(id: string, input: UpdateBuildingInput): Promise<Building> {
  return mutate<Building>(`/buildings/${encodeURIComponent(id)}`, 'PUT', input);
}

export async function changeBuildingArea(id: string, input: ChangeBuildingAreaInput): Promise<Building> {
  return mutate<Building>(`/buildings/${encodeURIComponent(id)}/area`, 'PATCH', input);
}

export async function deactivateBuilding(id: string): Promise<void> {
  return mutate<void>(`/buildings/${encodeURIComponent(id)}/deactivate`, 'PATCH');
}

export async function activateBuilding(id: string): Promise<void> {
  return mutate<void>(`/buildings/${encodeURIComponent(id)}/activate`, 'PATCH');
}

// ==========================================
// UC13: Tầng (Floor Management)
// ==========================================
export async function getFloors(buildingId: string): Promise<Floor[]> {
  return request<Floor[]>(`/buildings/${encodeURIComponent(buildingId)}/floors`);
}

async function saveFloor(path: string, method: 'POST' | 'PUT', input: CreateFloorInput): Promise<Floor> {
  try {
    const saved = await mutate<Floor>(path, method, input);
    if (!saved?.id) throw new PropertyApiError(0, connectionMessages.unconfirmed, {}, true);
    return saved;
  } catch (error) {
    if (error instanceof PropertyApiError && error.status === 500) {
      throw new PropertyApiError(500, method === 'POST'
        ? 'Thêm tầng không thành công. Vui lòng thử lại sau'
        : 'Cập nhật tầng không thành công. Vui lòng thử lại sau');
    }
    if (error instanceof PropertyApiError && [502, 504].includes(error.status)) {
      throw new PropertyApiError(error.status, connectionMessages.unavailable, {}, true);
    }
    throw error;
  }
}

export async function createFloor(buildingId: string, input: CreateFloorInput): Promise<Floor> {
  return saveFloor(`/buildings/${encodeURIComponent(buildingId)}/floors`, 'POST', input);
}

export async function deleteFloor(buildingId: string, floorId: string): Promise<void> {
  return mutate<void>('/buildings/' + encodeURIComponent(buildingId) + '/floors/' + encodeURIComponent(floorId), 'DELETE');
}

export async function updateFloor(buildingId: string, floorId: string, input: UpdateFloorInput): Promise<Floor> {
  return saveFloor(`/buildings/${encodeURIComponent(buildingId)}/floors/${encodeURIComponent(floorId)}`, 'PUT', input);
}

// ==========================================
// UC13 & UC14: Phòng (Room Management)
// ==========================================
export async function getRoomsByBuilding(buildingId: string): Promise<Room[]> {
  return request<Room[]>(`/buildings/${encodeURIComponent(buildingId)}/rooms`);
}

export async function createRoom(buildingId: string, input: CreateRoomInput): Promise<Room> {
  return mutate<Room>(`/buildings/${encodeURIComponent(buildingId)}/rooms`, 'POST', input);
}

export async function getRoomDetail(roomId: string, buildingId?: string): Promise<RoomDetail> {
  const path = buildingId
    ? `/buildings/${encodeURIComponent(buildingId)}/rooms/${encodeURIComponent(roomId)}`
    : `/rooms/${encodeURIComponent(roomId)}/detail`;
  return request<RoomDetail>(path);
}

export async function updateRoom(roomId: string, input: UpdateRoomInput, buildingId?: string): Promise<Room> {
  const path = buildingId
    ? `/buildings/${encodeURIComponent(buildingId)}/rooms/${encodeURIComponent(roomId)}`
    : `/rooms/${encodeURIComponent(roomId)}`;
  return mutate<Room>(path, 'PUT', input);
}

// ==========================================
// UC15: Tra cứu & Theo dõi phòng (Room Query & Tracking)
// ==========================================
export async function searchRooms(params: RoomFilterParams): Promise<RoomSearchItem[]> {
  const query = new URLSearchParams();
  if (params.keyword?.trim()) query.set('keyword', params.keyword.trim());
  if (params.areaId) query.set('areaId', params.areaId);
  if (params.buildingId) query.set('buildingId', params.buildingId);
  if (params.floorId) query.set('floorId', params.floorId);
  if (params.status) query.set('status', params.status);

  const qs = query.toString();
  return request<RoomSearchItem[]>(`/rooms/search${qs ? `?${qs}` : ''}`);
}

export async function getBuildingOverview(buildingId: string): Promise<BuildingOverview> {
  return request<BuildingOverview>(`/buildings/${encodeURIComponent(buildingId)}/overview`);
}

export async function getRoomHistory(roomId: string): Promise<RoomHistory> {
  return request<RoomHistory>(`/rooms/${encodeURIComponent(roomId)}/history`);
}

