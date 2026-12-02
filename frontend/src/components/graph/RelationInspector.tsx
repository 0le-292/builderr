import { useState, useEffect } from 'react'
import { X, Search, Plus, Save, Trash2 } from 'lucide-react'
import { Edge, Node } from 'reactflow'
import { relationsApi, Relation, RELATION_TAXONOMY, RelationKind } from '../../api/relations'
import { useWorld } from '../../contexts/WorldContext'
import { useQueryClient } from '@tanstack/react-query'

interface RelationInspectorProps {
  selectedNode: Node | null
  selectedEdge: Edge | null
  nodes: Node[]
  edges: Edge[]
  liveRelations: Relation[]
  onClose: () => void
  onRelationsChanged?: () => void
}

export function RelationInspector({ selectedNode, selectedEdge, nodes, edges, liveRelations, onClose, onRelationsChanged }: RelationInspectorProps) {
  const { world } = useWorld()
  const queryClient = useQueryClient()
  
  const [editingRelation, setEditingRelation] = useState<Partial<Relation> | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  // Sync selected edge to editing state
  useEffect(() => {
    if (selectedEdge) {
      const liveRel = liveRelations.find(r => r.id === selectedEdge.id)
      if (liveRel) {
        setEditingRelation({ ...liveRel })
      } else {
        // Fallback for new unpersisted edges if any
        setEditingRelation({
          id: selectedEdge.id,
          source_id: selectedEdge.source,
          target_id: selectedEdge.target,
          type: (selectedEdge.data?.type as RelationKind) || 'neutral',
          metadata_: { trust: 50, tension: 0 }
        })
      }
    } else {
      setEditingRelation(null)
    }
  }, [selectedEdge, liveRelations])

  const handleSave = async () => {
    if (!editingRelation || !world) return
    setIsSaving(true)
    try {
      if (editingRelation.id && !editingRelation.id.startsWith('new_')) {
        await relationsApi.update(editingRelation.id, editingRelation as any)
      } else {
        await relationsApi.create({
          ...editingRelation,
          world_id: world.id,
        } as any)
      }
      queryClient.invalidateQueries({ queryKey: ['relations'] })
      onRelationsChanged?.()
      onClose()
    } catch (e) {
      console.error('Failed to save relation', e)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!editingRelation?.id || editingRelation.id.startsWith('new_')) {
      onClose()
      return
    }
    if (!window.confirm("Delete this relation?")) return
    setIsSaving(true)
    try {
      await relationsApi.delete(editingRelation.id)
      queryClient.invalidateQueries({ queryKey: ['relations'] })
      onRelationsChanged?.()
      onClose()
    } catch (e) {
      console.error('Failed to delete relation', e)
    } finally {
      setIsSaving(false)
    }
  }

  if (!selectedNode && !selectedEdge) return null

  // If an edge is selected, show Edge Editor
  if (selectedEdge) {
    const sourceNode = nodes.find(n => n.id === selectedEdge.source)
    const targetNode = nodes.find(n => n.id === selectedEdge.target)

    return (
      <div className="w-80 h-full bg-[#111] border-l border-[#222] shadow-2xl flex flex-col absolute right-0 top-0 z-50 animate-in slide-in-from-right">
        <div className="p-4 border-b border-[#222] flex justify-between items-center bg-[#161616]">
          <h3 className="font-bold text-gray-100">Edit Relation</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18} /></button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* Connection Summary */}
          <div className="bg-[#1a1a1a] p-3 rounded border border-[#2a2a2a] text-sm flex flex-col space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-500">From</span>
              <span className="font-medium text-gray-200">{sourceNode?.data.name || 'Unknown'}</span>
            </div>
            <div className="flex justify-between border-t border-[#2a2a2a] pt-2">
              <span className="text-gray-500">To</span>
              <span className="font-medium text-gray-200">{targetNode?.data.name || 'Unknown'}</span>
            </div>
          </div>

          {/* Relation Type */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">Relation Class</label>
            <select 
              value={editingRelation?.type || 'neutral'}
              onChange={e => setEditingRelation({...editingRelation, type: e.target.value as RelationKind})}
              className="w-full bg-[#1a1a1a] border border-[#333] rounded px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500"
            >
              {Object.entries(RELATION_TAXONOMY).map(([key, def]) => (
                <option key={key} value={key}>{def.label}</option>
              ))}
            </select>
          </div>

          {/* Strength Slider */}
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">Trust</label>
                <span className="text-xs text-blue-400">{editingRelation?.metadata_?.trust || 0}%</span>
              </div>
              <input 
                type="range" min="0" max="100" 
                value={editingRelation?.metadata_?.trust || 0}
                onChange={e => setEditingRelation({...editingRelation, metadata_: { ...editingRelation?.metadata_, trust: parseInt(e.target.value) }})}
                className="w-full accent-blue-500" 
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">Tension</label>
                <span className="text-xs text-red-400">{editingRelation?.metadata_?.tension || 0}%</span>
              </div>
              <input 
                type="range" min="0" max="100" 
                value={editingRelation?.metadata_?.tension || 0}
                onChange={e => setEditingRelation({...editingRelation, metadata_: { ...editingRelation?.metadata_, tension: parseInt(e.target.value) }})}
                className="w-full accent-red-500" 
              />
            </div>
          </div>

          <div className="flex items-center space-x-2 pt-2">
            <input 
              type="checkbox" 
              checked={editingRelation?.is_secret || false} 
              onChange={e => setEditingRelation({...editingRelation, is_secret: e.target.checked})}
              className="rounded bg-[#1a1a1a] border-[#333]" 
            />
            <label className="text-sm text-gray-300">Is Secret?</label>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">Internal Notes</label>
            <textarea 
              value={editingRelation?.description || ''}
              onChange={e => setEditingRelation({...editingRelation, description: e.target.value})}
              className="w-full h-24 bg-[#1a1a1a] border border-[#333] rounded px-3 py-2 text-sm text-gray-200 focus:outline-none focus:border-blue-500 resize-none"
              placeholder="Why does this relation exist?"
            />
          </div>
        </div>

        <div className="p-4 border-t border-[#222] bg-[#161616] flex space-x-2">
          <button 
            onClick={handleDelete}
            disabled={isSaving}
            className="px-3 bg-[#1a1a1a] hover:bg-red-900/50 text-gray-400 hover:text-red-400 border border-[#333] hover:border-red-900 rounded flex items-center justify-center transition-colors"
            title="Delete Relation"
          >
            <Trash2 size={16} />
          </button>
          <button 
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-medium py-2 rounded flex items-center justify-center transition-colors disabled:opacity-50"
          >
            <Save size={16} className="mr-2" /> {isSaving ? 'Saving...' : 'Save Relation'}
          </button>
        </div>
      </div>
    )
  }

  // If a node is selected, show Node Context
  const connectedEdges = edges.filter(e => e.source === selectedNode?.id || e.target === selectedNode?.id)
  
  return (
    <div className="w-80 h-full bg-[#111] border-l border-[#222] shadow-2xl flex flex-col absolute right-0 top-0 z-50 animate-in slide-in-from-right">
      <div className="p-4 border-b border-[#222] flex justify-between items-center bg-[#161616]">
        <h3 className="font-bold text-gray-100 truncate">{selectedNode?.data.name}</h3>
        <button onClick={onClose} className="text-gray-500 hover:text-white shrink-0 ml-2"><X size={18} /></button>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Node Overview */}
        <div className="space-y-1">
          <div className="text-[10px] font-bold tracking-widest text-gray-500 uppercase">Entity Type</div>
          <div className="text-sm text-gray-200 capitalize">{selectedNode?.type?.replace('Node', '')}</div>
        </div>
        
        {/* Relations List */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase">Relations ({connectedEdges.length})</label>
            <button className="text-xs text-blue-400 hover:text-blue-300 flex items-center">
              <Plus size={12} className="mr-1" /> New
            </button>
          </div>
          
          <div className="space-y-2">
            {connectedEdges.length === 0 ? (
              <div className="text-xs text-gray-600 italic">No relations recorded.</div>
            ) : (
              connectedEdges.map(edge => {
                const isSource = edge.source === selectedNode?.id
                const otherNodeId = isSource ? edge.target : edge.source
                const otherNode = nodes.find(n => n.id === otherNodeId)
                
                return (
                  <div key={edge.id} className="bg-[#1a1a1a] p-2 rounded border border-[#2a2a2a] flex justify-between items-center cursor-pointer hover:border-[#444] transition-colors">
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs text-gray-200 font-medium truncate">{otherNode?.data.name || 'Unknown'}</span>
                      <span className="text-[10px] text-gray-500 capitalize">{edge.data?.type || 'Relation'}</span>
                    </div>
                    <div className="shrink-0 ml-2">
                      {isSource ? <span className="text-[9px] px-1.5 py-0.5 bg-[#222] text-gray-400 rounded border border-[#333]">OUT</span> : <span className="text-[9px] px-1.5 py-0.5 bg-blue-900/30 text-blue-400 rounded border border-blue-900/50">IN</span>}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
