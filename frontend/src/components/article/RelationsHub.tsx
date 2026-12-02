import { useState, useMemo } from 'react'
import { RelationDomain } from '../../data/mockArticleData'
import { LayoutGrid, Network, ArrowRight, ArrowLeft } from 'lucide-react'
import { Entity } from '../../api/entities'
import { useParams, Link } from 'react-router-dom'

interface RelationsHubProps {
  currentArticleId: string
  allArticles: Entity[]
}

// Temporary interface until we have real relations backend
interface DerivedRelation {
  id: string
  sourceId: string
  targetId: string
  type: string
  domain: RelationDomain
  label: string
  isDerived: true
}

export function RelationsHub({ currentArticleId, allArticles }: RelationsHubProps) {
  const [viewMode, setViewMode] = useState<'cards' | 'graph'>('cards')
  const [activeDomain, setActiveDomain] = useState<RelationDomain | 'all'>('all')
  const { worldId } = useParams<{ worldId?: string }>()
  const worldParam = worldId || ''

  // Derive relations from metadata dynamically
  const relations = useMemo(() => {
    const derived: DerivedRelation[] = []
    
    // Mapping rules from metadata fields to Relation types
    const addDerived = (sourceEntity: Entity, targetId: string, label: string, domain: RelationDomain) => {
      // Validate target actually exists
      if (!targetId || !allArticles.some(e => e.id === targetId)) return
      derived.push({
        id: `derived_${sourceEntity.id}_${targetId}_${label.replace(/\s+/g, '_')}`,
        sourceId: sourceEntity.id,
        targetId: targetId,
        type: label.toLowerCase().replace(/\s+/g, '_'),
        label,
        domain,
        isDerived: true
      })
    }

    allArticles.forEach(entity => {
      const meta = entity.metadata_ || {}
      const essential = meta.essential || {}
      const identity = meta.identity || {}
      
      addDerived(entity, identity.origin, 'Born in', 'structural')
      addDerived(entity, identity.residence, 'Resides in', 'structural')
      addDerived(entity, essential.primaryAffiliationId, 'Affiliated with', 'structural')
      addDerived(entity, essential.rulingBody, 'Ruled by', 'political')
      addDerived(entity, essential.leader, 'Led by', 'structural')
      addDerived(entity, essential.headquarters, 'Headquartered in', 'structural')
      addDerived(entity, essential.creator, 'Created by', 'narrative')
      addDerived(entity, essential.currentOwner, 'Owned by', 'narrative')
    })

    return derived
  }, [allArticles])

  // Filter relations involving this article
  const relevantRelations = relations.filter(r => r.sourceId === currentArticleId || r.targetId === currentArticleId)
  
  // Filter by domain tab
  const displayedRelations = activeDomain === 'all' 
    ? relevantRelations 
    : relevantRelations.filter(r => r.domain === activeDomain)

  const domains: { id: RelationDomain | 'all', label: string }[] = [
    { id: 'all', label: 'All Relations' },
    { id: 'family', label: 'Kinship' },
    { id: 'political', label: 'Diplomatic' },
    { id: 'structural', label: 'Structural' },
    { id: 'narrative', label: 'Narrative' }
  ]

  return (
    <div className="mt-12 border-t border-[#222] pt-8 pb-12">
      
      {/* Hub Header */}
      <div className="flex justify-between items-end mb-6">
        <div>
          <h3 className="text-xl font-bold text-white mb-1">Relations Hub</h3>
          <p className="text-sm text-gray-400">Connections sourced from the unified graph model.</p>
        </div>
        <div className="flex space-x-2">
          <button 
            onClick={() => setViewMode('cards')}
            className={`p-2 rounded border transition-colors ${viewMode === 'cards' ? 'bg-[#222] border-[#444] text-white' : 'bg-[#111] border-[#222] text-gray-500 hover:text-gray-300'}`}
          >
            <LayoutGrid size={16} />
          </button>
          <button 
            onClick={() => setViewMode('graph')}
            className={`p-2 rounded border transition-colors ${viewMode === 'graph' ? 'bg-[#222] border-[#444] text-white' : 'bg-[#111] border-[#222] text-gray-500 hover:text-gray-300'}`}
          >
            <Network size={16} />
          </button>
        </div>
      </div>

      {/* Domain Tabs */}
      <div className="flex space-x-1 border-b border-[#222] mb-6 overflow-x-auto scrollbar-hide">
        {domains.map(d => (
          <button
            key={d.id}
            onClick={() => setActiveDomain(d.id)}
            className={`px-4 py-2 text-sm font-medium tracking-wide border-b-2 transition-colors whitespace-nowrap ${
              activeDomain === d.id 
                ? 'border-blue-500 text-blue-400' 
                : 'border-transparent text-gray-500 hover:text-gray-300'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Content Area */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {displayedRelations.length === 0 ? (
            <div className="col-span-full py-8 text-center text-gray-500 italic">No relations recorded in this domain.</div>
          ) : (
            displayedRelations.map(rel => {
              const isSource = rel.sourceId === currentArticleId
              const targetEntityId = isSource ? rel.targetId : rel.sourceId
              const targetEntity = allArticles.find(e => e.id === targetEntityId)
              
              if (!targetEntity) return null

              return (
                <div key={rel.id} className="bg-[#161616] border border-[#2a2a2a] rounded-lg p-4 hover:border-[#444] transition-colors group">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-gray-500 uppercase tracking-widest">{targetEntity.type} {(targetEntity.metadata_ as any)?.kind && `· ${(targetEntity.metadata_ as any).kind}`}</span>
                      <Link to={`/w/${worldParam}/archive/${targetEntity.slug}`} className="text-base font-bold text-gray-200 hover:text-blue-400 hover:underline transition-colors block">
                        {targetEntity.name}
                      </Link>
                    </div>
                    {isSource ? (
                      <div className="flex items-center space-x-1 text-gray-500 bg-[#222] px-2 py-0.5 rounded text-[10px] border border-[#333]">
                        <span>OUT</span> <ArrowRight size={10} />
                      </div>
                    ) : (
                      <div className="flex items-center space-x-1 text-blue-400 bg-blue-900/30 px-2 py-0.5 rounded text-[10px] border border-blue-900/50">
                        <ArrowLeft size={10} /> <span>IN</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex flex-col space-y-2 bg-[#111] p-2 rounded border border-[#222]">
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-mono text-gray-400">{rel.label || rel.type.replace('_', ' ')}</span>
                      {rel.isDerived && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded border border-blue-900/50 bg-blue-900/20 text-blue-400 font-semibold uppercase tracking-widest">
                          Derived
                        </span>
                      )}
                    </div>
                    {/* rel.notes logic removed since derived relations don't have notes currently */}
                  </div>
                </div>
              )
            })
          )}
        </div>
      ) : (
        <div className="w-full h-80 bg-[#111] border border-[#222] rounded-lg flex items-center justify-center relative overflow-hidden">
          {/* A placeholder for a mini React Flow instance */}
          <div className="absolute inset-0 pattern-grid opacity-20" style={{ backgroundSize: '20px 20px', backgroundImage: 'radial-gradient(circle, #333 1px, transparent 1px)' }} />
          <div className="text-center z-10">
            <Network size={32} className="mx-auto text-gray-600 mb-2" />
            <p className="text-sm text-gray-400">Mini-Graph View</p>
            <p className="text-[10px] text-gray-500 uppercase tracking-widest mt-1">Shows 1-hop connections dynamically.</p>
          </div>
        </div>
      )}

    </div>
  )
}
