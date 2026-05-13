import axios from "axios";

export const api = axios.create({
  baseURL: "http://localhost:5000/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");

  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export const setAuth = (token) => {
  api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
};

export const clearAuth = () => {
  delete api.defaults.headers.common["Authorization"];
  localStorage.removeItem("token");
};
