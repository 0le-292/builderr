import axios from 'axios'

// Configure base URL
const api = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

export type NodeKind = 'folder' | 'article'

export interface EntityMetadata {
  kind?: string
  roles?: string[]
  essential?: any
  identity?: any
  description?: any
  capabilities?: any
  narrative?: any
  tags?: string[]
}

export interface Entity {
  id: string
  world_id: string
  parent_id: string | null
  node_kind: NodeKind
  type: string | null
  name: string
  slug: string
  content: string | null
  metadata_: EntityMetadata | null
  created_at?: string
  updated_at?: string
}

export interface EntityCreate {
  world_id: string
  parent_id?: string | null
  node_kind: NodeKind
  type?: string | null
  name: string
  slug: string
  content?: string
  metadata_?: EntityMetadata
}

export interface EntityUpdate {
  parent_id?: string | null
  type?: string | null
  name?: string
  content?: string
  // Note: slug is omitted to ensure URL stability
  metadata_?: EntityMetadata
}

export const entitiesApi = {
  async getAll(worldId: string): Promise<Entity[]> {
    const response = await api.get(`/entities/?world_id=${worldId}`)
    return response.data
  },

  async getById(id: string): Promise<Entity> {
    const response = await api.get(`/entities/${id}`)
    return response.data
  },

  async create(data: EntityCreate): Promise<Entity> {
    const response = await api.post('/entities/', data)
    return response.data
  },

  async update(id: string, data: EntityUpdate): Promise<Entity> {
    const response = await api.put(`/entities/${id}`, data)
    return response.data
  },

  async updateParent(id: string, parentId: string | null): Promise<Entity> {
    const response = await api.put(`/entities/${id}`, { parent_id: parentId })
    return response.data
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/entities/${id}`)
  }
}
