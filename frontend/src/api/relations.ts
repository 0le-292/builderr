import axios from 'axios'

const api = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

export type RelationKind = 
  | 'alliance' 
  | 'war' 
  | 'rivalry' 
  | 'vassalage' 
  | 'trade' 
  | 'espionage' 
  | 'covert_funding' 
  | 'occupation' 
  | 'dependency' 
  | 'non_aggression_pact' 
  | 'generic'

export interface RelationTaxonomyDef {
  label: string
  symmetric: boolean
}

export const RELATION_TAXONOMY: Record<RelationKind, RelationTaxonomyDef> = {
  alliance: { label: 'Alliance', symmetric: true },
  war: { label: 'War', symmetric: true },
  rivalry: { label: 'Rivalry', symmetric: true },
  vassalage: { label: 'Vassalage', symmetric: false }, // Source is Vassal of Target
  trade: { label: 'Trade Agreement', symmetric: true },
  espionage: { label: 'Espionage', symmetric: false }, // Source spies on Target
  covert_funding: { label: 'Covert Funding', symmetric: false }, // Source funds Target
  occupation: { label: 'Occupation', symmetric: false }, // Source occupies Target
  dependency: { label: 'Dependency', symmetric: false }, // Source depends on Target
  non_aggression_pact: { label: 'Non-Aggression Pact', symmetric: true },
  generic: { label: 'Related To', symmetric: true },
}

export interface Relation {
  id: string
  world_id: string
  source_id: string
  target_id: string
  type: RelationKind
  strength?: number
  confidence?: number
  is_secret: boolean
  is_legitimate: boolean
  start_date?: string
  end_date?: string
  description?: string
  metadata_?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export interface RelationCreate {
  world_id: string
  source_id: string
  target_id: string
  type: RelationKind
  strength?: number
  confidence?: number
  is_secret?: boolean
  is_legitimate?: boolean
  start_date?: string
  end_date?: string
  description?: string
  metadata_?: Record<string, any>
}

export interface RelationUpdate {
  type?: RelationKind
  strength?: number
  confidence?: number
  is_secret?: boolean
  is_legitimate?: boolean
  start_date?: string
  end_date?: string
  description?: string
  metadata_?: Record<string, any>
}

export const relationsApi = {
  async getAll(worldId: string): Promise<Relation[]> {
    const response = await api.get(`/relations/?world_id=${worldId}`)
    return response.data
  },

  async getById(id: string): Promise<Relation> {
    const response = await api.get(`/relations/${id}`)
    return response.data
  },

  async create(data: RelationCreate): Promise<Relation> {
    const response = await api.post('/relations/', data)
    return response.data
  },

  async update(id: string, data: RelationUpdate): Promise<Relation> {
    const response = await api.put(`/relations/${id}`, data)
    return response.data
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/relations/${id}`)
  }
}
