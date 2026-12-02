import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:8000/api/v1",
  headers: {
    "Content-Type": "application/json",
  },
});

export interface GraphView {
  id: string;
  world_id: string;
  mode: string;
  layout_data: any;
  created_at: string;
  updated_at: string;
}

export const graphViewsApi = {
  async get(worldId: string, mode: string): Promise<GraphView> {
    const response = await api.get(`/worlds/${worldId}/views/${mode}`);
    return response.data;
  },

  async upsert(worldId: string, mode: string, layoutData: any): Promise<GraphView> {
    const response = await api.put(`/worlds/${worldId}/views/${mode}`, { mode, layout_data: layoutData });
    return response.data;
  }
};
