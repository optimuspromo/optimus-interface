import axios from "axios";

export const API_BASE_URL = "https://automacao-promocoes-production.up.railway.app";

const TOKEN_KEY = "token";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

// Request interceptor — anexa JWT
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Response interceptor — logout automático em 401
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error?.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem(TOKEN_KEY);
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

// ============== Funções da API ==============

export const login = (data) => api.post("/login", data);

export const conectar = () => api.post("/conectar");

export const getQR = (id) => api.get(`/qr/${id}`);

export const getStatus = (id) => api.get(`/status/${id}`);

export const getGrupos = (id) => api.get(`/grupos/${id}`);

export const getAutomacao = () => api.get("/automacao");

export const toggleAutomacao = () => api.post("/automacao/toggle");

export const setDestinos = (id, data) => api.post(`/destinos/${id}`, data);

export const sendTest = (id, data) => api.post(`/test-send/${id}`, data);

// ============== Compatibilidade (serviços agrupados) ==============

export const authService = {
  login: (user, pass) => login({ user, pass }),
};

export const sessionService = {
  conectar: (payload) => (payload ? api.post("/conectar", payload) : conectar()),
  qr: getQR,
  status: getStatus,
  grupos: getGrupos,
  destinos: setDestinos,
  testSend: sendTest,
};

export const automacaoService = {
  list: getAutomacao,
  toggle: (payload) => (payload ? api.post("/automacao/toggle", payload) : toggleAutomacao()),
};

export default api;
