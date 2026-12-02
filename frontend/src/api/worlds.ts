import axios from 'axios'

const api = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

export interface World {
  id: string
  name: string
  slug: string
  fts_language_config: string
  created_at: string
  updated_at: string
}

export interface WorldMetrics {
  total_entities: number;
  active_relations: number;
  draft_count: number;
  entities_by_type: { type: string; count: number }[];
  recent_creations: { id: string; name: string; type: string; created_at: string }[];
  recent_edits: { id: string; name: string; type: string; updated_at: string }[];
  top_connected_entities: { name: string; connections: number }[];
  recent_relations: { id: string; source_name: string; created_at: string }[];
  recent_activity: { type: string; timestamp: string; description: string }[];
}

export const worldsApi = {
  async getAll(): Promise<World[]> {
    const response = await api.get('/worlds/')
    return response.data
  },

  async getBySlug(slug: string): Promise<World> {
    const response = await api.get(`/worlds/slug/${slug}`)
    return response.data
  },

  async getMetrics(worldId: string): Promise<WorldMetrics> {
    const response = await api.get(`/worlds/${worldId}/metrics`)
    return response.data
  },

  async create(name: string, slug: string): Promise<World> {
    const response = await api.post('/worlds/', { name, slug })
    return response.data
  },

  getExportUrl(worldId: string): string {
    return `${api.defaults.baseURL}/worlds/${worldId}/export`
  },

  async import(file: File): Promise<World> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await api.post('/worlds/import', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
    return response.data
  }
}
