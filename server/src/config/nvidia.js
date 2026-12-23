import './env.js';

export const nvidiaConfig = {
  get apiKey() {
    return process.env.NVIDIA_API_KEY || '';
  },
  get baseURL() {
    return process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1';
  },
  get model() {
    return process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b';
  },
  get timeoutMs() {
    return Number(process.env.NVIDIA_TIMEOUT_MS) || 90000;
  },
  temperature: 0.3,
  topP: 0.95,
  maxTokens: 4096,
};
