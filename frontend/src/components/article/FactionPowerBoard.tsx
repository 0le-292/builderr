import { useState, useEffect } from 'react'
import { Plus, Users, ShieldAlert, Key, Zap, ChevronRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { relationsApi, Relation } from '../../api/relations'
import { entitiesApi, Entity } from '../../api/entities'
import { useWorld } from '../../contexts/WorldContext'

interface FactionPowerBoardProps {
  currentEntity: Entity
  allEntities: Entity[]
}

export function FactionPowerBoard({ currentEntity, allEntities }: FactionPowerBoardProps) {
  const { world } = useWorld()
  const navigate = useNavigate()
  
  const [subfactions, setSubfactions] = useState<Entity[]>([])
  const [relations, setRelations] = useState<Relation[]>([])
  const [loading, setLoading] = useState(true)

  // Create Subfaction Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [newSubName, setNewSubName] = useState('')
  const [newSubKind, setNewSubKind] = useState('')
  const [newSubDesc, setNewSubDesc] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  useEffect(() => {
    if (world) {
      loadData()
    }
  }, [world, currentEntity.id, allEntities])

  const loadData = async () => {
    if (!world) return
    setLoading(true)
    try {
      // Find official subfactions
      const subs = allEntities.filter(e => e.parent_id === currentEntity.id && ['group', 'faction'].includes(e.type?.toLowerCase() || ''))
      setSubfactions(subs)

      // Fetch all relations to compute metrics
      const allRels = await relationsApi.getAll(world.id)
      setRelations(allRels)
    } catch (e) {
      console.error('Failed to load power board data', e)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateSubfaction = async () => {
    if (!world || !newSubName.trim()) return
    setIsCreating(true)

    try {
      const slug = newSubName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.random().toString(36).substring(2, 6)
      const newEntity = await entitiesApi.create({
        world_id: world.id,
        parent_id: currentEntity.id,
        node_kind: 'article',
        type: 'group',
        name: newSubName.trim(),
        slug: slug,
        metadata_: {
          kind: newSubKind.trim() || undefined,
          description: {
            shortSummary: newSubDesc.trim() || undefined
          }
        }
      })
      // Add the new entity to our local state so it appears immediately without redirecting
      setSubfactions(prev => [...prev, newEntity])
      setIsCreateOpen(false)
      setNewSubName('')
      setNewSubKind('')
      setNewSubDesc('')
    } catch (e) {
      console.error("Failed to create subfaction", e)
      alert("Failed to create subfaction")
    } finally {
      setIsCreating(false)
    }
  }

  if (loading) return <div className="p-8 text-gray-500 flex justify-center">Loading Power Board...</div>

  return (
    <div className="flex flex-col h-full w-full bg-[#0B0F19]">
      <div className="flex justify-between items-center p-6 border-b border-[#222] bg-[#1a1a1a]">
        <div>
          <h2 className="text-xl font-bold text-white">Internal Power Board</h2>
          <p className="text-sm text-gray-400">Official Subfactions vs Real Influence Dynamics for {currentEntity.name}</p>
        </div>
        <button 
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold transition-colors"
        >
          <Plus size={16} className="mr-2" />
          Create Subfaction
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-8 scrollbar-thin scrollbar-thumb-[#333]">
        {subfactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-gray-500 mt-20 max-w-md mx-auto text-center border border-dashed border-[#333] rounded-xl p-12 bg-[#141822]/50">
            <Users size={48} className="mb-4 text-gray-600" />
            <h3 className="text-xl font-bold text-gray-300 mb-2">No Subfactions Yet</h3>
            <p className="text-sm text-gray-400 mb-6 leading-relaxed">
              Subfactions allow you to model internal blocs, noble houses, political wings, or regional branches within {currentEntity.name}. Creating them lets you track internal loyalties, rivalries, and secret connections.
            </p>
            <button 
              onClick={() => setIsCreateOpen(true)}
              className="flex items-center px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold transition-colors"
            >
              <Plus size={16} className="mr-2" />
              Create First Subfaction
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {subfactions.map(sub => {
              // Compute Metrics for this subfaction
              const parentRels = relations.filter(r => 
                (r.source_id === currentEntity.id && r.target_id === sub.id) ||
                (r.target_id === currentEntity.id && r.source_id === sub.id)
              )
              
              // Get trust/tension from explicit relations with the parent (if any)
              let trust = parentRels.reduce((acc, r) => acc + (r.metadata_?.trust || 0), 0) / (parentRels.filter(r => r.metadata_?.trust !== undefined).length || 1)
              let tension = parentRels.reduce((acc, r) => acc + (r.metadata_?.tension || 0), 0) / (parentRels.filter(r => r.metadata_?.tension !== undefined).length || 1)
              
              // Find external connections (relations that do NOT involve the parent)
              const independentRels = relations.filter(r => 
                (r.source_id === sub.id || r.target_id === sub.id) &&
                r.source_id !== currentEntity.id && r.target_id !== currentEntity.id
              )
              const rivalries = independentRels.filter(r => r.type === 'rivalry' || r.type === 'hostility')
              const secretLinks = independentRels.filter(r => r.is_secret)

              const stabilityScore = trust - tension
              
              let loyaltyStatus = 'Unknown'
              let loyaltyColor = 'text-gray-400'
              if (parentRels.length > 0) {
                if (stabilityScore > 20) {
                  loyaltyStatus = 'Loyal'
                  loyaltyColor = 'text-green-400'
                } else if (stabilityScore < -20) {
                  loyaltyStatus = 'Rebellious'
                  loyaltyColor = 'text-red-400'
                } else {
                  loyaltyStatus = 'Strained'
                  loyaltyColor = 'text-yellow-400'
                }
              }

              return (
                <div key={sub.id} className="bg-[#141822] border border-[#2a2a2a] rounded-xl p-6 flex flex-col hover:border-[#444] transition-colors relative overflow-hidden">
                  
                  {/* Visual Loyalty Indicator Line */}
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                    parentRels.length === 0 ? 'bg-gray-600' :
                    stabilityScore > 20 ? 'bg-green-500' : 
                    stabilityScore < -20 ? 'bg-red-500' : 'bg-yellow-500'
                  }`} />

                  <div className="flex justify-between items-start mb-4 pl-2">
                    <div>
                      <Link to={`/w/${world?.slug}/archive/${sub.slug}`} className="text-xl font-bold text-gray-100 hover:text-blue-400 transition-colors flex items-center">
                        {sub.name}
                        <ChevronRight size={18} className="ml-1 opacity-50" />
                      </Link>
                      <div className="text-sm text-gray-400 mt-1 capitalize">
                        Official Status: <span className="text-gray-200">{sub.metadata_?.kind || 'Subfaction'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-2 pl-2">
                    {/* Relationship with Parent */}
                    <div className="bg-[#1a1f2e] rounded-lg p-4 border border-[#2a3040] flex flex-col justify-center">
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="text-[10px] uppercase tracking-widest text-gray-500 font-semibold">Loyalty to Parent</h4>
                      </div>

                      {/* Declared Layer */}
                      {sub.metadata_?.identity?.publicPosture && (
                        <div className="mb-3 border-b border-[#2a3040] pb-2">
                          <div className="text-[9px] text-gray-500 uppercase tracking-widest mb-0.5">Declared Posture</div>
                          <div className="text-sm font-bold text-gray-200">{sub.metadata_.identity.publicPosture}</div>
                        </div>
                      )}

                      {/* Derived Layer */}
                      <div>
                        <div className="text-[9px] text-gray-500 uppercase tracking-widest mb-0.5">Derived from Relations</div>
                        {parentRels.length > 0 ? (
                          <div className="flex flex-col space-y-1">
                            <span className={`text-lg font-bold ${loyaltyColor}`}>{loyaltyStatus}</span>
                            <span className="text-xs text-gray-400">
                              Trust: {Math.round(trust)}% &bull; Tension: {Math.round(tension)}%
                            </span>
                          </div>
                        ) : (
                          <div className="text-sm text-gray-500 italic flex items-center mt-1">
                            <span className="font-medium text-gray-600 mr-2">Unknown</span>
                            <span className="text-xs">(No explicit relation data)</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Independent Activity (Real Power Dynamics) */}
                    <div className="bg-[#1a1f2e] rounded-lg p-4 border border-[#2a3040] flex flex-col justify-center">
                      <h4 className="text-[10px] uppercase tracking-widest text-gray-500 mb-2 font-semibold">Independent Activity</h4>
                      
                      {independentRels.length > 0 ? (
                        <div className="space-y-2">
                          <div className="flex items-center text-sm">
                            <ShieldAlert size={14} className={`mr-2 ${rivalries.length > 0 ? 'text-orange-400' : 'text-gray-600'}`} />
                            <span className="text-gray-400">Active Rivalries:</span>
                            <span className="ml-auto font-bold text-gray-200">{rivalries.length}</span>
                          </div>
                          <div className="flex items-center text-sm">
                            <Key size={14} className={`mr-2 ${secretLinks.length > 0 ? 'text-purple-400' : 'text-gray-600'}`} />
                            <span className="text-gray-400">Secret Links:</span>
                            <span className="ml-auto font-bold text-gray-200">{secretLinks.length}</span>
                          </div>
                          <div className="flex items-center text-sm">
                            <Zap size={14} className="mr-2 text-blue-400" />
                            <span className="text-gray-400">Total Connections:</span>
                            <span className="ml-auto font-bold text-gray-200">{independentRels.length}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-gray-500 italic py-2">
                          No known external connections.
                        </div>
                      )}
                    </div>
                  </div>
                  
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Creation Modal */}
      {isCreateOpen && (
        <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a1a] border border-[#333] rounded-xl shadow-2xl max-w-md w-full flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#333] flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">Create Subfaction</h3>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="flex flex-col space-y-1.5">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Subfaction Name <span className="text-red-500">*</span></label>
                <input 
                  autoFocus
                  type="text" 
                  value={newSubName} 
                  onChange={e => setNewSubName(e.target.value)} 
                  placeholder="e.g. House Stark, The Kingsguard" 
                  className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2 focus:outline-none focus:border-blue-500" 
                />
              </div>

              <div className="flex flex-col space-y-1.5">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Kind / Type (Optional)</label>
                <input 
                  type="text" 
                  value={newSubKind} 
                  onChange={e => setNewSubKind(e.target.value)} 
                  placeholder="e.g. Noble House, Military Order" 
                  className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2 focus:outline-none focus:border-blue-500" 
                />
              </div>

              <div className="flex flex-col space-y-1.5">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Short Summary (Optional)</label>
                <textarea 
                  rows={3} 
                  value={newSubDesc} 
                  onChange={e => setNewSubDesc(e.target.value)} 
                  className="bg-[#111] border border-[#333] text-sm text-gray-200 rounded px-3 py-2 resize-none focus:outline-none focus:border-blue-500" 
                  placeholder="Brief description of this subfaction..." 
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#333] flex justify-end space-x-3 bg-[#111]">
              <button 
                onClick={() => setIsCreateOpen(false)} 
                className="px-4 py-2 text-gray-400 hover:text-white text-sm font-medium transition-colors"
                disabled={isCreating}
              >
                Cancel
              </button>
              <button 
                onClick={handleCreateSubfaction} 
                disabled={!newSubName.trim() || isCreating} 
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded transition-colors flex items-center"
              >
                {isCreating ? "Creating..." : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
