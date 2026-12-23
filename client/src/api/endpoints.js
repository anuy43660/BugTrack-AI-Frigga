import { apiClient } from './client';

export const authApi = {
  register: (payload) => apiClient.post('/auth/register', payload).then((r) => r.data.data),
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data.data),
  updateMe: (payload) => apiClient.patch('/auth/me', payload).then((r) => r.data.data),
  logout: () => apiClient.post('/auth/logout').then((r) => r.data),
};

export const usersApi = {
  list: (params) => apiClient.get('/users', { params }).then((r) => r.data.data.users),
  create: (payload) => apiClient.post('/users', payload).then((r) => r.data.data.user),
  update: (id, payload) => apiClient.patch(`/users/${id}`, payload).then((r) => r.data.data.user),
};

export const projectsApi = {
  list: (params) => apiClient.get('/projects', { params }).then((r) => r.data.data.projects),
  create: (payload) => apiClient.post('/projects', payload).then((r) => r.data.data.project),
  getById: (id) => apiClient.get(`/projects/${id}`).then((r) => r.data.data),
  update: (id, payload) => apiClient.patch(`/projects/${id}`, payload).then((r) => r.data.data.project),
  remove: (id) => apiClient.delete(`/projects/${id}`).then((r) => r.data),
};

export const bugsApi = {
  list: (params) => apiClient.get('/bugs', { params }).then((r) => r.data.data),
  create: (formData) =>
    apiClient
      .post('/bugs', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data.data.bug),
  getById: (id) => apiClient.get(`/bugs/${id}`).then((r) => r.data.data),
  update: (id, payload) => apiClient.patch(`/bugs/${id}`, payload).then((r) => r.data.data.bug),
  updateStatus: (id, payload) =>
    apiClient.patch(`/bugs/${id}/status`, payload).then((r) => r.data.data.bug),
  assign: (id, assignedTo) =>
    apiClient.patch(`/bugs/${id}/assign`, { assignedTo }).then((r) => r.data.data.bug),
  remove: (id) => apiClient.delete(`/bugs/${id}`).then((r) => r.data),
  getRelated: (id) => apiClient.get(`/bugs/${id}/related`).then((r) => r.data.data.relatedBugs),
  fetchScreenshotBlob: (bugId, screenshotId) =>
    apiClient
      .get(`/bugs/${bugId}/screenshots/${screenshotId}`, { responseType: 'blob' })
      .then((r) => r.data),
};

export const commentsApi = {
  list: (bugId) => apiClient.get(`/bugs/${bugId}/comments`).then((r) => r.data.data.comments),
  create: (bugId, message) =>
    apiClient.post(`/bugs/${bugId}/comments`, { message }).then((r) => r.data.data.comment),
};

export const aiApi = {
  analyzeBug: (bugId) => apiClient.post(`/bugs/${bugId}/analyze`).then((r) => r.data.data),
  listBugAnalyses: (bugId) =>
    apiClient.get(`/bugs/${bugId}/analyses`).then((r) => r.data.data.analyses),
  listRecent: () => apiClient.get('/analyses').then((r) => r.data.data.analyses),
  getById: (analysisId) =>
    apiClient.get(`/analyses/${analysisId}`).then((r) => r.data.data.analysis),
};

export const analyticsApi = {
  dashboard: () => apiClient.get('/analytics/dashboard').then((r) => r.data.data),
  bugs: () => apiClient.get('/analytics/bugs').then((r) => r.data.data),
  developers: () => apiClient.get('/analytics/developers').then((r) => r.data.data.developers),
};
