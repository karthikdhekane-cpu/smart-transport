// API Client with Firebase ID token authentication

import { auth } from './firebase';

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: any;
  signal?: AbortSignal;
}

export class ApiResponseError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

export async function apiRequest<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  if (!endpoint.startsWith('/api/')) throw new Error('Invalid API endpoint');
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const token = await user.getIdToken();
  const response = await fetch(endpoint, {
    method: options.method || 'GET',
    signal: options.signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ApiResponseError(response.status, data.error || `API error: ${response.status}`, typeof data.code === "string" && /^[A-Z_]{1,60}$/.test(data.code) ? data.code : undefined);
  }

  return data;
}

// Student APIs
export const studentApi = {
  getAll: () => apiRequest<{ students: any[] }>('/api/students', { method: 'GET' }),
  create: (data: any) => apiRequest<{ student: any }>('/api/students', { method: 'POST', body: data }),
  update: (id: string, data: any) => apiRequest<{ student: any }>(`/api/students/${id}`, { method: 'PUT', body: data }),
  delete: (studentId: string) => apiRequest<{ message: string }>(`/api/students`, { method: 'DELETE', body: { studentId } }),
};

// Driver APIs
export const driverApi = {
  getAll: () => apiRequest<{ drivers: any[] }>('/api/drivers', { method: 'GET' }),
  getMe: () => apiRequest<{ driver: any }>('/api/drivers/me', { method: 'GET' }),
  create: (data: any) => apiRequest<{ driver: any }>('/api/drivers', { method: 'POST', body: data }),
  update: (id: string, data: any) => apiRequest<{ driver: any }>(`/api/drivers/${id}`, { method: 'PUT', body: data }),
  delete: (driverId: string) => apiRequest<{ message: string }>(`/api/drivers`, { method: 'DELETE', body: { driverId } }),
};

// Bus APIs
export const busApi = {
  getAll: () => apiRequest<{ buses: any[] }>('/api/buses', { method: 'GET' }),
  getById: (busId: string) => apiRequest<{ bus: any }>(`/api/buses/${busId}`, { method: 'GET' }),
  create: (data: any) => apiRequest<{ bus: any }>('/api/buses', { method: 'POST', body: data }),
  update: (id: string, data: any) => apiRequest<{ bus: any }>(`/api/buses/${id}`, { method: 'PUT', body: data }),
  delete: (busId: string) => apiRequest<{ message: string }>(`/api/buses`, { method: 'DELETE', body: { busId } }),
};

// Route APIs
export const routeApi = {
  getAll: () => apiRequest<{ routes: any[] }>('/api/routes', { method: 'GET' }),
  getById: (routeId: string) => apiRequest<{ route: any }>(`/api/routes/${routeId}`, { method: 'GET' }),
  create: (data: any) => apiRequest<{ route: any }>('/api/routes', { method: 'POST', body: data }),
  update: (id: string, data: any) => apiRequest<{ route: any }>(`/api/routes/${id}`, { method: 'PUT', body: data }),
  delete: (routeId: string) => apiRequest<{ message: string }>(`/api/routes`, { method: 'DELETE', body: { routeId } }),
};

// Assignment APIs
export const assignmentApi = {
  assignBus: (data: { busId: string; driverId?: string; routeId?: string }) => 
    apiRequest<{ message: string }>('/api/assignments/bus', { method: 'POST', body: data }),
  clearBusAssignments: (data: { busId: string; driverId?: string; routeId?: string }) => 
    apiRequest<{ message: string }>('/api/assignments/bus', { method: 'DELETE', body: data }),
  assignDriver: (data: { driverId: string; busId: string }) => 
    apiRequest<{ message: string }>('/api/assignments/driver', { method: 'POST', body: data }),
  clearDriverAssignment: (data: { driverId?: string; busId: string }) => 
    apiRequest<{ message: string }>('/api/assignments/driver', { method: 'DELETE', body: data }),
};

// Trip APIs
export const tripApi = {
  getAll: (busId?: string, driverId?: string) => {
    const filters = new URLSearchParams();
    if (busId) filters.set('busId', busId);
    if (driverId) filters.set('driverId', driverId);
    const query = filters.toString();
    return apiRequest<{ trips: any[] }>('/api/trips' + (query ? '?' + query : ''));
  },
  getById: (tripId: string) => apiRequest<{ trip: any }>(`/api/trips/${tripId}`, { method: 'GET' }),
  create: (data: any) => apiRequest<{ trip: any }>('/api/trips', { method: 'POST', body: data }),
  update: (tripId: string, data: any) => apiRequest<{ trip: any }>(`/api/trips/${tripId}`, { method: 'PUT', body: data }),
  delete: (tripId: string) => apiRequest<{ message: string }>(`/api/trips/${tripId}`, { method: 'DELETE' }),
};
