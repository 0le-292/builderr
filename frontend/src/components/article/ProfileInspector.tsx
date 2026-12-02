import { useState, useEffect } from 'react'
import { ChevronDown, ChevronRight, User, Sparkles, BookOpen, MapPin, Shield, Box, Plus, X, ShieldAlert, Key, Zap, Edit2 } from 'lucide-react'
import { Entity } from '../../api/entities'
import { relationsApi } from '../../api/relations'
import { useWorld } from '../../contexts/WorldContext'
import { useNavigate, useLocation } from 'react-router-dom'

interface ProfileInspectorProps {
  article: Entity
  allEntities: Entity[]
  onMetadataChange: (newMetadata: any) => void
}

const CollapsibleSection = ({ title, icon: Icon, children, defaultOpen = false }: any) => {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-[#2a2a2a] last:border-0">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 bg-[#161616] hover:bg-[#1a1a1a] transition-colors group"
      >
        <div className="flex items-center space-x-2 text-gray-400 group-hover:text-gray-200">
          <Icon size={14} />
          <span className="text-[11px] font-bold tracking-widest uppercase">{title}</span>
        </div>
        {isOpen ? <ChevronDown size={14} className="text-gray-500" /> : <ChevronRight size={14} className="text-gray-500" />}
      </button>
      {isOpen && (
        <div className="p-3 bg-[#111] space-y-3">
          {children}
        </div>
      )}
    </div>
  )
}

// Compact Form Controls
const TextInput = ({ label, value, onChange, placeholder = '' }: any) => (
  <div className="flex flex-col space-y-1.5">
    <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">{label}</label>
    <input 
      type="text" 
      value={value || ''} 
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="bg-[#1a1a1a] border border-[#2a2a2a] text-sm text-gray-200 rounded-lg px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 transition-colors"
    />
  </div>
)

const TextAreaInput = ({ label, value, onChange, placeholder = '', rows = 3 }: any) => (
  <div className="flex flex-col space-y-1.5">
    <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">{label}</label>
    <textarea 
      value={value || ''} 
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="bg-[#1a1a1a] border border-[#2a2a2a] text-sm text-gray-200 rounded-lg px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 transition-colors resize-none scrollbar-thin scrollbar-thumb-[#333]"
    />
  </div>
)

const SelectInput = ({ label, value, onChange, options }: any) => (
  <div className="flex flex-col space-y-1.5">
    <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">{label}</label>
    <select 
      value={value || ''} 
      onChange={(e) => onChange(e.target.value)}
      className="bg-[#1a1a1a] border border-[#2a2a2a] text-sm text-gray-200 rounded-lg px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 transition-colors"
    >
      <option value="">-- Select --</option>
      {options.map((opt: string) => <option key={opt} value={opt}>{opt}</option>)}
    </select>
  </div>
)

const StringListInput = ({ label, items, onChange, placeholder = 'Add item...' }: any) => {
  const safeItems = items || []
  const [newItem, setNewItem] = useState('')
  const handleAdd = () => {
    if (newItem.trim()) {
      onChange([...safeItems, newItem.trim()])
      setNewItem('')
    }
  }
  const handleRemove = (idx: number) => {
    onChange(safeItems.filter((_: any, i: number) => i !== idx))
  }
  return (
    <div className="flex flex-col space-y-1.5">
      <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">{label}</label>
      <div className="flex flex-col space-y-1.5">
        {safeItems.map((item: string, idx: number) => (
          <div key={idx} className="flex items-center justify-between bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5">
            <span className="text-sm text-gray-200 truncate">{item}</span>
            <button onClick={() => handleRemove(idx)} className="text-gray-500 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 rounded"><X size={14}/></button>
          </div>
        ))}
        <div className="flex items-center space-x-1 mt-1">
          <input 
            type="text" 
            value={newItem} 
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder={placeholder}
            className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] text-sm text-gray-200 rounded-lg px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 transition-colors"
          />
          <button onClick={handleAdd} className="p-1.5 bg-[#222] hover:bg-[#333] text-gray-300 rounded-lg border border-[#333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50">
            <Plus size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

const EntitySelectInput = ({ label, value, onChange, allEntities, allowedTypes, placeholder = 'Search entities...' }: any) => {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')

  const available = allEntities.filter((e: any) => {
    if (allowedTypes && (!e.type || !allowedTypes.includes(e.type.toLowerCase()))) return false
    if (search && !e.name.toLowerCase().includes(search.toLowerCase())) return false
    return true
  }).slice(0, 50) // Limit to 50 for performance

  const selected = allEntities.find((e: any) => e.id === value)

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange(null)
    setIsOpen(false)
    setSearch('')
  }

  const handleSelect = (id: string) => {
    onChange(id)
    setIsOpen(false)
    setSearch('')
  }

  return (
    <div className="flex flex-col space-y-1.5 relative">
      <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">{label}</label>
      
      {!isOpen && (
        <div 
          onClick={() => setIsOpen(true)}
          className={`flex items-center justify-between border text-sm rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors ${
            selected 
              ? 'bg-[#161616] border-[#333] hover:border-[#444] text-blue-400 font-medium' 
              : 'bg-[#1a1a1a] border-[#2a2a2a] hover:border-[#444] text-gray-500 italic'
          }`}
        >
          <span className="truncate pr-2">{selected ? selected.name : placeholder}</span>
          {selected ? (
            <button onClick={handleClear} className="text-gray-500 hover:text-red-400 p-0.5"><X size={14}/></button>
          ) : (
            <ChevronDown size={14} className="text-gray-500" />
          )}
        </div>
      )}

      {isOpen && (
        <div className="absolute top-0 left-0 w-full z-50 bg-[#111] border border-[#333] rounded-lg shadow-xl overflow-hidden flex flex-col">
          <div className="p-2 border-b border-[#222] flex items-center">
            <input 
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type to search..."
              className="w-full bg-transparent text-sm text-gray-200 outline-none"
            />
            <button onClick={() => setIsOpen(false)} className="text-gray-500 hover:text-gray-300 ml-2"><X size={14}/></button>
          </div>
          <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-[#333]">
            {available.length === 0 ? (
              <div className="p-3 text-xs text-gray-500 text-center italic">No matching entities</div>
            ) : (
              available.map((e: any) => (
                <div 
                  key={e.id} 
                  onClick={() => handleSelect(e.id)}
                  className="px-3 py-2 hover:bg-[#1a1a1a] cursor-pointer flex justify-between items-center group border-b border-[#1a1a1a] last:border-0"
                >
                  <span className="text-sm text-gray-300 group-hover:text-blue-400 truncate pr-2">{e.name}</span>
                  <span className="text-[10px] text-gray-600 uppercase tracking-widest shrink-0">{e.type}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const SubfactionPowerReadout = ({ articleId, parentId }: { articleId: string, parentId: string }) => {
  const { world } = useWorld()
  const navigate = useNavigate()
  const location = useLocation()
  const [relations, setRelations] = useState<any[]>([])
  
  useEffect(() => {
    if (world) {
      relationsApi.getAll(world.id).then(setRelations).catch(console.error)
    }
  }, [articleId, world])

  const parentRels = relations.filter(r => r.source_id === parentId || r.target_id === parentId)
  const independentRels = relations.filter(r => 
    (r.source_id === articleId || r.target_id === articleId) &&
    r.source_id !== parentId && r.target_id !== parentId
  )
  const rivalries = independentRels.filter(r => r.type === 'rivalry' || r.type === 'hostility')
  const secretLinks = independentRels.filter(r => r.is_secret)

  let trust = parentRels.reduce((acc, r) => acc + (r.metadata_?.trust || 0), 0) / (parentRels.filter(r => r.metadata_?.trust !== undefined).length || 1)
  let tension = parentRels.reduce((acc, r) => acc + (r.metadata_?.tension || 0), 0) / (parentRels.filter(r => r.metadata_?.tension !== undefined).length || 1)
  const stabilityScore = trust - tension

  let loyaltyStatus = 'Unknown'
  let loyaltyColor = 'text-gray-500'
  if (parentRels.length > 0) {
    if (stabilityScore > 20) { loyaltyStatus = 'Loyal'; loyaltyColor = 'text-green-500' }
    else if (stabilityScore < -20) { loyaltyStatus = 'Rebellious'; loyaltyColor = 'text-red-500' }
    else { loyaltyStatus = 'Strained'; loyaltyColor = 'text-yellow-500' }
  }

  return (
    <div className="bg-[#161616] border border-[#2a2a2a] rounded-lg p-3 mt-3 space-y-3">
      <div className="text-[10px] font-bold tracking-widest text-gray-500 uppercase flex items-center justify-between border-b border-[#2a2a2a] pb-2 mb-2">
        <span>Derived Metrics</span>
        <span className="text-gray-600 font-normal normal-case italic">(From Relations Graph)</span>
      </div>
      
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-gray-400">Calculated Loyalty</span>
          <span className={`font-bold ${loyaltyColor}`}>{loyaltyStatus}</span>
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>Trust: {Math.round(trust)}%</span>
          <span>Tension: {Math.round(tension)}%</span>
        </div>
      </div>

      <div className="pt-2 border-t border-[#2a2a2a] space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-gray-400 flex items-center"><ShieldAlert size={12} className="mr-1" /> Active Rivalries</span>
          <span className="text-gray-300 font-medium">{rivalries.length}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-gray-400 flex items-center"><Key size={12} className="mr-1" /> Secret Links</span>
          <span className="text-gray-300 font-medium">{secretLinks.length}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-gray-400 flex items-center"><Zap size={12} className="mr-1" /> External Connections</span>
          <span className="text-gray-300 font-medium">{independentRels.length}</span>
        </div>
      </div>
      
      <div className="pt-3">
        <button 
          onClick={() => navigate('?tab=diplomacy')}
          className="w-full flex items-center justify-center py-2 px-3 bg-[#1a1a1a] hover:bg-[#222] border border-[#333] text-blue-400 hover:text-blue-300 rounded-lg text-xs font-semibold transition-colors"
        >
          <Edit2 size={12} className="mr-2" />
          Manage Relations
        </button>
      </div>
    </div>
  )
}

export function ProfileInspector({ article, allEntities, onMetadataChange }: ProfileInspectorProps) {
  // Safe accessor for metadata
  const meta = article.metadata_ || {}
  const essential = meta.essential || {}
  const identity = meta.identity || {}
  const description = meta.description || {}
  const capabilities = meta.capabilities || {}
  const narrative = meta.narrative || {}

  // Helper to update deeply nested fields
  const updateField = (group: string, field: string, value: any) => {
    const newMeta = { ...meta }
    if (!newMeta[group]) newMeta[group] = {}
    newMeta[group] = { ...newMeta[group], [field]: value }
    onMetadataChange(newMeta)
  }

  // Helper to update top-level metadata fields (like kind)
  const updateTopLevel = (field: string, value: any) => {
    onMetadataChange({ ...meta, [field]: value })
  }

  // -- CHARACTER SCHEMA --
  if (article.type?.toLowerCase() === 'character') {
    return (
      <div className="w-80 h-full flex flex-col bg-[#111] border-l border-[#222] overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-[#333]">
        <div className="p-4 bg-[#1a1a1a] border-b border-[#222]">
          <h2 className="text-xl font-bold text-white mb-2 truncate">{article.name}</h2>
          <TextInput label="Subtype (Kind)" value={meta.kind} onChange={(v: string) => updateTopLevel('kind', v)} placeholder="e.g. Human, Android" />
        </div>

        <div className="flex-1 flex flex-col">
          <CollapsibleSection title="Essential" icon={User} defaultOpen={true}>
            <StringListInput label="Aliases / Titles" items={essential.aliases} onChange={(v: string[]) => updateField('essential', 'aliases', v)} />
            <div className="grid grid-cols-2 gap-3 mt-3">
              <TextInput label="Pronouns" value={essential.pronouns} onChange={(v: string) => updateField('essential', 'pronouns', v)} />
              <SelectInput label="Status" value={essential.status} onChange={(v: string) => updateField('essential', 'status', v)} options={['Alive', 'Deceased', 'Unknown']} />
            </div>
            <div className="mt-3">
              <EntitySelectInput label="Primary Affiliation" value={essential.primaryAffiliationId} onChange={(v: string) => updateField('essential', 'primaryAffiliationId', v)} allEntities={allEntities} allowedTypes={['group']} />
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Identity & Vitality" icon={User}>
            <TextInput label="Birth / Creation Date" value={identity.birthDate} onChange={(v: string) => updateField('identity', 'birthDate', v)} />
            <div className="mt-3"><EntitySelectInput label="Origin (Location)" value={identity.origin} onChange={(v: string) => updateField('identity', 'origin', v)} allEntities={allEntities} allowedTypes={['location']} /></div>
            <div className="mt-3"><EntitySelectInput label="Residence (Location)" value={identity.residence} onChange={(v: string) => updateField('identity', 'residence', v)} allEntities={allEntities} allowedTypes={['location']} /></div>
          </CollapsibleSection>

          <CollapsibleSection title="Description" icon={BookOpen} defaultOpen={true}>
            <TextAreaInput label="Short Summary" value={description.shortSummary} onChange={(v: string) => updateField('description', 'shortSummary', v)} />
            <div className="mt-3"><TextAreaInput label="Physical Traits" value={description.physicalTraits} onChange={(v: string) => updateField('description', 'physicalTraits', v)} /></div>
            <div className="mt-3"><TextAreaInput label="Personality Traits" value={description.personalityTraits} onChange={(v: string) => updateField('description', 'personalityTraits', v)} /></div>
          </CollapsibleSection>

          <CollapsibleSection title="Capabilities" icon={Sparkles}>
            <StringListInput label="Skills & Capabilities" items={capabilities.skills} onChange={(v: string[]) => updateField('capabilities', 'skills', v)} />
            <div className="mt-3"><StringListInput label="Signature Items" items={capabilities.signatureItemsIds} onChange={(v: string[]) => updateField('capabilities', 'signatureItemsIds', v)} /></div>
          </CollapsibleSection>

          <CollapsibleSection title="Narrative" icon={BookOpen}>
            <SelectInput label="POV Character" value={narrative.pov ? 'Yes' : 'No'} onChange={(v: string) => updateField('narrative', 'pov', v === 'Yes')} options={['Yes', 'No']} />
            <div className="mt-3"><TextInput label="Arc Status" value={narrative.arcStatus} onChange={(v: string) => updateField('narrative', 'arcStatus', v)} /></div>
            <div className="mt-3"><SelectInput label="Spoiler Level" value={narrative.spoilerLevel} onChange={(v: string) => updateField('narrative', 'spoilerLevel', v)} options={['None', 'Low', 'High', 'Critical']} /></div>
          </CollapsibleSection>
        </div>
      </div>
    )
  }

  // -- LOCATION SCHEMA STUB --
  if (article.type?.toLowerCase() === 'location') {
    return (
      <div className="w-80 h-full flex flex-col bg-[#111] border-l border-[#222]">
        <div className="p-4 bg-[#1a1a1a] border-b border-[#222]"><h2 className="text-xl font-bold text-white mb-2 truncate">{article.name}</h2></div>
        <CollapsibleSection title="Essential" icon={MapPin} defaultOpen={true}>
          <TextInput label="Location Kind" value={meta.kind} onChange={(v: string) => updateTopLevel('kind', v)} placeholder="e.g. Planet, City" />
          <div className="mt-3"><TextInput label="Climate" value={essential.climate} onChange={(v: string) => updateField('essential', 'climate', v)} /></div>
          <div className="mt-3"><TextInput label="Population" value={essential.population} onChange={(v: string) => updateField('essential', 'population', v)} /></div>
          <div className="mt-3"><EntitySelectInput label="Ruling Body" value={essential.rulingBody} onChange={(v: string) => updateField('essential', 'rulingBody', v)} allEntities={allEntities} allowedTypes={['group']} /></div>
        </CollapsibleSection>
        <CollapsibleSection title="Details" icon={MapPin}>
          <StringListInput label="Resources" items={description.resources} onChange={(v: string[]) => updateField('description', 'resources', v)} />
          <div className="mt-3"><StringListInput label="Points of Interest" items={description.poi} onChange={(v: string[]) => updateField('description', 'poi', v)} /></div>
        </CollapsibleSection>
      </div>
    )
  }

  // -- GROUP (FACTION) SCHEMA --
  if (article.type?.toLowerCase() === 'group') {
    return (
      <div className="w-80 h-full flex flex-col bg-[#111] border-l border-[#222] overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-[#333]">
        <div className="p-4 bg-[#1a1a1a] border-b border-[#222]">
          <h2 className="text-xl font-bold text-white mb-2 truncate">{article.name}</h2>
          <TextInput label="Faction Type (Kind)" value={meta.kind} onChange={(v: string) => updateTopLevel('kind', v)} placeholder="e.g. Noble House, Corporation, Guild" />
        </div>
        
        <div className="flex-1 flex flex-col">
          <CollapsibleSection title="Essential Structure" icon={Shield} defaultOpen={true}>
            <EntitySelectInput label="Official Leader" value={essential.leader} onChange={(v: string) => updateField('essential', 'leader', v)} allEntities={allEntities} allowedTypes={['character']} />
            <div className="mt-3"><EntitySelectInput label="Seat / Headquarters" value={essential.headquarters} onChange={(v: string) => updateField('essential', 'headquarters', v)} allEntities={allEntities} allowedTypes={['location']} /></div>
            <div className="mt-3"><TextInput label="Size / Influence" value={essential.size} onChange={(v: string) => updateField('essential', 'size', v)} /></div>
          </CollapsibleSection>
          
          <CollapsibleSection title="Faction Profile" icon={Sparkles} defaultOpen={true}>
            <SelectInput label="Internal Stability" value={identity.stability} onChange={(v: string) => updateField('identity', 'stability', v)} options={['Ironclad', 'Stable', 'Restless', 'Fractured', 'Collapsing']} />
            <div className="mt-3"><TextInput label="Public Image" value={identity.publicImage} onChange={(v: string) => updateField('identity', 'publicImage', v)} placeholder="e.g. Benevolent, Tyrannical, Secretive" /></div>
            <div className="mt-3"><TextAreaInput label="Actual Power Centers" value={identity.powerCenters} onChange={(v: string) => updateField('identity', 'powerCenters', v)} placeholder="Who actually holds the power behind the scenes?" /></div>
          </CollapsibleSection>

          <CollapsibleSection title="Interests & Resources" icon={Box}>
            <StringListInput label="Core Goals" items={capabilities.goals} onChange={(v: string[]) => updateField('capabilities', 'goals', v)} placeholder="Add goal..." />
            <div className="mt-3"><StringListInput label="Key Resources / Strengths" items={capabilities.resources} onChange={(v: string[]) => updateField('capabilities', 'resources', v)} placeholder="Add resource..." /></div>
          </CollapsibleSection>

          {/* Subfaction Power & Loyalty Section */}
          {article.parent_id && (
            <CollapsibleSection title="Power & Loyalty" icon={ShieldAlert} defaultOpen={true}>
              <SelectInput 
                label="Declared Posture" 
                value={identity.publicPosture} 
                onChange={(v: string) => updateField('identity', 'publicPosture', v)} 
                options={['Loyal (Official)', 'Neutral', 'Vocal Critic', 'Open Rebellion', 'Hidden / Covert']} 
              />
              <SubfactionPowerReadout articleId={article.id} parentId={article.parent_id} />
            </CollapsibleSection>
          )}

          <CollapsibleSection title="Internal Tensions" icon={BookOpen}>
            <TextAreaInput label="Major Internal Conflicts" value={narrative.internalConflicts} onChange={(v: string) => updateField('narrative', 'internalConflicts', v)} rows={4} placeholder="Describe rivalries, splinter groups, or ideological divides..." />
          </CollapsibleSection>
        </div>
      </div>
    )
  }

  // -- ITEM SCHEMA STUB --
  if (article.type?.toLowerCase() === 'item') {
    return (
      <div className="w-80 h-full flex flex-col bg-[#111] border-l border-[#222]">
        <div className="p-4 bg-[#1a1a1a] border-b border-[#222]"><h2 className="text-xl font-bold text-white mb-2 truncate">{article.name}</h2></div>
        <CollapsibleSection title="Essential" icon={Box} defaultOpen={true}>
          <TextInput label="Item Kind" value={meta.kind} onChange={(v: string) => updateTopLevel('kind', v)} placeholder="e.g. Weapon, Relic" />
          <div className="mt-3"><EntitySelectInput label="Creator" value={essential.creator} onChange={(v: string) => updateField('essential', 'creator', v)} allEntities={allEntities} allowedTypes={['character', 'group']} /></div>
          <div className="mt-3"><EntitySelectInput label="Current Owner" value={essential.currentOwner} onChange={(v: string) => updateField('essential', 'currentOwner', v)} allEntities={allEntities} allowedTypes={['character', 'group']} /></div>
          <div className="mt-3"><TextAreaInput label="Properties" value={description.properties} onChange={(v: string) => updateField('description', 'properties', v)} /></div>
        </CollapsibleSection>
      </div>
    )
  }

  // FALLBACK GENERIC
  return (
    <div className="w-80 h-full bg-[#111] border-l border-[#222] p-4 text-sm text-gray-500 italic">
      Inspector does not have a specialized form for type "{article.type || 'unknown'}".
    </div>
  )
}
