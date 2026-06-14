import axios from "axios";

const TOKEN_KEY = "token";

export const API_BASE_URL = "https://automacao-promocoes-production.up.railway.app";

const authApi = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

export const auth = {
  getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(TOKEN_KEY);
  },
  setToken(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
  logout() {
    this.clear();
  },
  isAuthenticated(): boolean {
    const token = this.getToken();
    if (!token) return false;
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1]));
        if (payload.exp && payload.exp * 1000 < Date.now()) {
          this.clear();
          return false;
        }
      }
      return true;
    } catch {
      return true;
    }
  },
  async login(user: string, pass: string): Promise<void> {
    try {
      const response = await authApi.post(
        "/login",
        { user, pass },
        { headers: { "Content-Type": "application/json" } }
      );
      const data = response.data ?? {};
      const token =
        data?.data?.token || data?.token || data?.access_token || data?.jwt;
      if (!token) throw new Error("Token não retornado pela API");
      this.setToken(token);
    } catch (err: any) {
      // Resposta HTTP recebida (ex: 401, 400, 500) — erro de credenciais/servidor
      if (err?.response) {
        const status = err.response.status;
        const data = err.response.data;
        const apiMsg = data?.message || data?.error || data?.erro;
        if (status === 401 || status === 403) {
          throw new Error(apiMsg || "Usuário ou senha inválidos");
        }
        if (status >= 500) {
          throw new Error(apiMsg || `Erro no servidor (${status}). Tente novamente.`);
        }
        throw new Error(apiMsg || `Falha no login (${status})`);
      }
      // Nenhuma resposta HTTP — falha de rede/CORS/DNS
      if (err?.request || err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
        throw new Error(
          "Não foi possível conectar à API. Verifique sua conexão com a internet."
        );
      }
      throw new Error(err?.message || "Erro inesperado ao fazer login");
    }
  },
  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const token = this.getToken();
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  },
};
