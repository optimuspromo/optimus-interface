declare module "@/services/api" {
  import type { AxiosInstance, AxiosResponse } from "axios";

  export const API_BASE_URL: string;

  export const login: (data: any) => Promise<AxiosResponse<any>>;
  export const conectar: () => Promise<AxiosResponse<any>>;
  export const getQR: (id: string) => Promise<AxiosResponse<any>>;
  export const getStatus: (id: string) => Promise<AxiosResponse<any>>;
  export const getGrupos: (id: string) => Promise<AxiosResponse<any>>;
  export const getAutomacao: () => Promise<AxiosResponse<any>>;
  export const toggleAutomacao: () => Promise<AxiosResponse<any>>;
  export const setDestinos: (id: string, data: any) => Promise<AxiosResponse<any>>;
  export const sendTest: (id: string, data: any) => Promise<AxiosResponse<any>>;

  export const authService: {
    login: (user: string, pass: string) => Promise<AxiosResponse<any>>;
  };

  export const sessionService: {
    conectar: (payload?: any) => Promise<AxiosResponse<any>>;
    qr: (id: string) => Promise<AxiosResponse<any>>;
    status: (id: string) => Promise<AxiosResponse<any>>;
    grupos: (id: string) => Promise<AxiosResponse<any>>;
    destinos: (id: string, payload: any) => Promise<AxiosResponse<any>>;
    testSend: (id: string, payload: any) => Promise<AxiosResponse<any>>;
  };

  export const automacaoService: {
    list: () => Promise<AxiosResponse<any>>;
    toggle: (payload?: any) => Promise<AxiosResponse<any>>;
  };

  const api: AxiosInstance;
  export default api;
}
