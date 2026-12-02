export type ArticleType = 
  | 'Character' | 'Location' | 'Group' | 'Event' 
  | 'Item' | 'Species' | 'Concept' | 'Resource' 
  | 'Document' | 'Generic'

export interface BaseArticle {
  id: string
  title: string
  type: ArticleType
  kind?: string // Lightweight subtype, e.g. 'planet', 'android', 'chapter'
  tags: string[]
  content: string // Markdown
  coverImage?: string
}

export interface CharacterSchema extends BaseArticle {
  type: 'Character'
  essential: {
    shortTitle?: string
    pronouns?: string
    status: 'Alive' | 'Dead' | 'Offline' | 'Missing'
    primaryAffiliationId?: string
  }
  advanced: {
    birthDate?: string
    deathDate?: string
    aliases?: string[]
    physicalTraits?: string
  }
  capabilities: {
    skills?: string[]
    augmentations?: string[]
    signatureItemsIds?: string[]
  }
  narrative: {
    pov?: boolean
    firstAppearanceId?: string
    arcStatus?: 'Not Started' | 'Active' | 'Concluded'
    spoilerLevel?: 'Safe' | 'Minor' | 'Major' | 'Endgame'
  }
}

export type RelationDomain = 'political' | 'family' | 'structural' | 'narrative'

export interface ArticleRelation {
  id: string
  sourceId: string
  targetId: string
  type: string
  domain: RelationDomain
  strength?: number
  isSecret?: boolean
  notes?: string
}

// --- MOCK DATA ---

export const mockArticles: Record<string, BaseArticle | CharacterSchema> = {
  'jon-snow': {
    id: 'jon-snow',
    title: 'Jon Snow',
    type: 'Character',
    kind: 'human',
    tags: ['North', 'Protagonist'],
    coverImage: 'https://images.unsplash.com/photo-1542466500-dccb2789cbbb?auto=format&fit=crop&w=800&q=80',
    content: `# The Bastard of Winterfell\n\nJon Snow is the purported bastard son of Ned Stark. Raised at Winterfell alongside his trueborn half-siblings...`,
    essential: {
      shortTitle: 'Lord Commander',
      pronouns: 'He/Him',
      status: 'Alive',
      primaryAffiliationId: 'nights-watch'
    },
    advanced: {
      birthDate: '283 AC',
      aliases: ['Lord Snow', 'The White Wolf'],
      physicalTraits: 'Dark brown hair, grey eyes, lean build.'
    },
    capabilities: {
      skills: ['Swordsmanship', 'Leadership', 'Direwolf Warging'],
      signatureItemsIds: ['longclaw']
    },
    narrative: {
      pov: true,
      firstAppearanceId: 'chapter-1',
      arcStatus: 'Active',
      spoilerLevel: 'Major'
    }
  } as CharacterSchema,
  
  'nights-watch': {
    id: 'nights-watch',
    title: 'The Night\'s Watch',
    type: 'Group',
    kind: 'military_order',
    tags: ['The Wall'],
    content: 'The military order which holds and guards the Wall...',
  },
  
  'ned-stark': {
    id: 'ned-stark',
    title: 'Eddard Stark',
    type: 'Character',
    kind: 'human',
    tags: ['North'],
    content: 'Lord of Winterfell and Warden of the North.',
  },
  
  'longclaw': {
    id: 'longclaw',
    title: 'Longclaw',
    type: 'Item',
    kind: 'weapon',
    tags: ['Valyrian Steel'],
    content: 'The ancestral Valyrian steel bastard sword of House Mormont.',
  }
}

export const mockRelations: ArticleRelation[] = [
  { id: 'r1', sourceId: 'ned-stark', targetId: 'jon-snow', type: 'parent_of', domain: 'family' },
  { id: 'r2', sourceId: 'jon-snow', targetId: 'nights-watch', type: 'member_of', domain: 'structural', notes: 'Lord Commander' },
  { id: 'r3', sourceId: 'jon-snow', targetId: 'longclaw', type: 'wields', domain: 'narrative' },
]
