import { useState, useEffect } from 'react'
import { Plus, Edit2, Trash2, Link as LinkIcon, AlertCircle } from 'lucide-react'
import { relationsApi, Relation, RELATION_TAXONOMY, RelationKind } from '../../api/relations'
import { Entity } from '../../api/entities'
import { useWorld } from '../../contexts/WorldContext'

interface FactionRelationsTabProps {
  currentEntity: Entity
  allEntities: Entity[]
}

export function FactionRelationsTab({ currentEntity, allEntities }: FactionRelationsTabProps) {
  const { world } = useWorld()
  const [relations, setRelations] = useState<Relation[]>([])
  const [loading, setLoading] = useState(true)

  // Editor state
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [editingRelation, setEditingRelation] = useState<Partial<Relation> | null>(null)

  useEffect(() => {
    if (world) {
      loadRelations()
    }
  }, [world, currentEntity.id])

  const loadRelations = async () => {
    if (!world) return
    setLoading(true)
    try {
      const allRels = await relationsApi.getAll(world.id)
      // Filter relations where this entity is source or target
      const relevant = allRels.filter(r => r.source_id === currentEntity.id || r.target_id === currentEntity.id)
      setRelations(relevant)
    } catch (e) {
      console.error('Failed to load relations', e)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this relation?")) return
    try {
      await relationsApi.delete(id)
      setRelations(relations.filter(r => r.id !== id))
    } catch (e) {
      console.error('Failed to delete relation', e)
    }
  }

  const handleSave = async () => {
    if (!editingRelation || !world) return
    try {
      if (editingRelation.id) {
        // Update
        const updated = await relationsApi.update(editingRelation.id, editingRelation as any)
        setRelations(relations.map(r => r.id === updated.id ? updated : r))
      } else {
        // Create
        const created = await relationsApi.create({
          ...editingRelation,
          world_id: world.id,
          source_id: currentEntity.id, // defaulting to current entity as source
        } as any)
        setRelations([...relations, created])
      }
      setIsEditorOpen(false)
      setEditingRelation(null)
    } catch (e) {
      console.error('Failed to save relation', e)
    }
  }

  const openNewRelation = () => {
    setEditingRelation({
      type: 'alliance',
      is_secret: false,
      is_legitimate: true,
      metadata_: { trust: 50, tension: 0 }
    })
    setIsEditorOpen(true)
  }

  if (loading) return <div className="p-8 text-gray-500 flex justify-center">Loading relations...</div>

  return (
    <div className="flex flex-col h-full w-full bg-[#111]">
      <div className="flex justify-between items-center p-6 border-b border-[#222] bg-[#1a1a1a]">
        <div>
          <h2 className="text-xl font-bold text-white">Faction Diplomacy & Relations</h2>
          <p className="text-sm text-gray-400">Explicit political connections for {currentEntity.name}</p>
        </div>
        <button 
          onClick={openNewRelation}
          className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold transition-colors"
        >
          <Plus size={16} className="mr-2" />
          Add Relation
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-[#333]">
        {relations.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-gray-500 mt-20">
            <LinkIcon size={48} className="mb-4 opacity-20" />
            <p>No direct explicit relations defined yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {relations.map(rel => {
              const isSource = rel.source_id === currentEntity.id
              const otherEntityId = isSource ? rel.target_id : rel.source_id
              const otherEntity = allEntities.find(e => e.id === otherEntityId)
              const taxonomy = RELATION_TAXONOMY[rel.type] || RELATION_TAXONOMY.generic

              return (
                <div key={rel.id} className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-5 flex flex-col">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center space-x-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-widest ${rel.is_secret ? 'bg-purple-900/50 text-purple-400' : 'bg-blue-900/50 text-blue-400'}`}>
                        {taxonomy.label}
                      </span>
                      {rel.is_secret && <span className="text-xs text-gray-500 border border-gray-600 px-1.5 rounded">SECRET</span>}
                    </div>
                    <div className="flex space-x-2">
                      <button onClick={() => { setEditingRelation(rel); setIsEditorOpen(true) }} className="text-gray-500 hover:text-white"><Edit2 size={14}/></button>
                      <button onClick={() => handleDelete(rel.id)} className="text-gray-500 hover:text-red-400"><Trash2 size={14}/></button>
                    </div>
                  </div>

                  <div className="flex items-center text-lg mb-4">
                    <span className="text-gray-400 text-sm mr-2">{isSource ? 'To' : 'From'}:</span>
                    <span className="font-bold text-gray-100">{otherEntity?.name || 'Unknown Entity'}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-sm text-gray-400 mb-4 bg-[#111] p-3 rounded border border-[#222]">
                    <div><span className="text-gray-600">Start:</span> {rel.start_date || '-'}</div>
                    <div><span className="text-gray-600">End:</span> {rel.end_date || '-'}</div>
                    {rel.metadata_?.trust !== undefined && <div><span className="text-gray-600">Trust:</span> {rel.metadata_.trust}%</div>}
                    {rel.metadata_?.tension !== undefined && <div><span className="text-gray-600">Tension:</span> {rel.metadata_.tension}%</div>}
                  </div>

                  {rel.description && (
                    <p className="text-sm text-gray-300 italic border-l-2 border-[#333] pl-3">"{rel.description}"</p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Editor Modal */}
      {isEditorOpen && editingRelation && (
        <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a1a] border border-[#333] rounded-xl shadow-2xl max-w-lg w-full flex flex-col max-h-full overflow-hidden">
            <div className="p-4 border-b border-[#333] flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">{editingRelation.id ? 'Edit Relation' : 'New Relation'}</h3>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex flex-col space-y-1.5">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Target Faction/Entity</label>
                <select 
                  className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2"
                  value={editingRelation.target_id || ''}
                  onChange={e => setEditingRelation({...editingRelation, target_id: e.target.value})}
                  disabled={!!editingRelation.id && editingRelation.source_id === currentEntity.id} // disable changing target if editing existing
                >
                  <option value="">-- Select Target --</option>
                  {allEntities.filter(e => e.id !== currentEntity.id && ['group', 'character'].includes(e.type?.toLowerCase() || '')).map(e => (
                    <option key={e.id} value={e.id}>{e.name} ({e.type})</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col space-y-1.5">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Relation Type</label>
                <select 
                  className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2"
                  value={editingRelation.type}
                  onChange={e => setEditingRelation({...editingRelation, type: e.target.value as RelationKind})}
                >
                  {Object.entries(RELATION_TAXONOMY).map(([key, def]) => (
                    <option key={key} value={key}>{def.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-6 pt-2">
                <label className="flex items-center space-x-2 text-sm text-gray-300">
                  <input type="checkbox" checked={editingRelation.is_secret} onChange={e => setEditingRelation({...editingRelation, is_secret: e.target.checked})} className="rounded bg-[#111] border-[#333]" />
                  <span>Is Secret?</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col space-y-1.5">
                  <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Start Date</label>
                  <input type="text" value={editingRelation.start_date || ''} onChange={e => setEditingRelation({...editingRelation, start_date: e.target.value})} placeholder="e.g. 298 AC" className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2" />
                </div>
                <div className="flex flex-col space-y-1.5">
                  <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">End Date</label>
                  <input type="text" value={editingRelation.end_date || ''} onChange={e => setEditingRelation({...editingRelation, end_date: e.target.value})} placeholder="e.g. 300 AC" className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2" />
                </div>
              </div>

              <div className="p-4 bg-[#111] border border-[#333] rounded-lg space-y-4">
                <div className="flex justify-between items-center mb-1">
                  <h4 className="text-[10px] uppercase tracking-widest text-gray-500 font-semibold">Relational Metrics (Optional)</h4>
                </div>
                
                <div className="flex flex-col space-y-1.5">
                  <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold flex justify-between">
                    <span>Trust (0-100)</span>
                    <span className="text-gray-400">{editingRelation.metadata_?.trust ?? 50}%</span>
                  </label>
                  <input 
                    type="range" min="0" max="100" 
                    value={editingRelation.metadata_?.trust ?? 50} 
                    onChange={e => setEditingRelation({...editingRelation, metadata_: { ...editingRelation.metadata_, trust: parseInt(e.target.value) }})} 
                    className="w-full accent-blue-500"
                  />
                </div>
                
                <div className="flex flex-col space-y-1.5">
                  <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold flex justify-between">
                    <span>Tension (0-100)</span>
                    <span className="text-gray-400">{editingRelation.metadata_?.tension ?? 0}%</span>
                  </label>
                  <input 
                    type="range" min="0" max="100" 
                    value={editingRelation.metadata_?.tension ?? 0} 
                    onChange={e => setEditingRelation({...editingRelation, metadata_: { ...editingRelation.metadata_, tension: parseInt(e.target.value) }})} 
                    className="w-full accent-red-500"
                  />
                </div>
              </div>

              <div className="flex flex-col space-y-1.5">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Notes / Context</label>
                <textarea rows={3} value={editingRelation.description || ''} onChange={e => setEditingRelation({...editingRelation, description: e.target.value})} className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2 resize-none" placeholder="Details about this relation..." />
              </div>
            </div>

            <div className="p-4 border-t border-[#333] flex justify-end space-x-3 bg-[#111]">
              <button onClick={() => setIsEditorOpen(false)} className="px-4 py-2 text-gray-400 hover:text-white text-sm font-medium transition-colors">Cancel</button>
              <button onClick={handleSave} disabled={!editingRelation.target_id} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded transition-colors">Save Relation</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
