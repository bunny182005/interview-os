import axios from "axios";
import { useAuthStore } from "@/store/authStore";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only treat 401 as a session expiry when it comes from an auth endpoint.
    // 401s from /api/judge/* are Judge0 authentication failures — they must NOT
    // log the user out or they will lose their interview session silently.
    const url: string = error.config?.url ?? "";
    const isAuthEndpoint = url.includes("/api/auth/");
    if (error.response?.status === 401 && isAuthEndpoint) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.detail || error.message || "Something went wrong.";
  }
  return "Something went wrong.";
}
