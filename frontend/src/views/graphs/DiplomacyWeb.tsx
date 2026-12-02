import { useCallback, useMemo, useState, useEffect, useRef } from 'react'
import ReactFlow, { Background, Controls, useNodesState, useEdgesState, Edge, Node, NodeDragHandler, ReactFlowProvider, useReactFlow, addEdge, Connection } from 'reactflow'
import { useParams } from 'react-router-dom'
import { toPng } from 'html-to-image'
import { Download, Image as ImageIcon, Save } from 'lucide-react'

import { ShieldNode, HexNode, PillNode, SquareNode, GroupContainerNode } from '../../components/graph/CustomNodes'
import { DiplomaticEdge, StructuralEdge } from '../../components/graph/CustomEdges'
import { useForceLayout } from '../../hooks/useForceLayout'
import { RelationInspector } from '../../components/graph/RelationInspector'
import { graphViewsApi } from '../../api/graphViews'

import { entitiesApi, Entity } from '../../api/entities'
import { relationsApi, Relation } from '../../api/relations'



type CanvasMode = 'HOUSES' | 'COUNTRIES' | 'FACTIONS' | 'MIXED'

function DiplomacyWebContent() {
  const { worldId } = useParams<{ worldId: string }>()
  const { setViewport, getViewport, toObject, fitView } = useReactFlow()

  const [mode, setMode] = useState<CanvasMode>('MIXED')
  const [isGroupingEnabled, setIsGroupingEnabled] = useState(true)
  
  // Selection State for Inspector
  const [selectedNode, setSelectedNode] = useState<Node | null>(null)
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null)

  // Loading state for fetching persisted layout
  const [isLoadingLayout, setIsLoadingLayout] = useState(true)
  const [isPhysicsSettling, setIsPhysicsSettling] = useState(true)
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])

  const [liveEntities, setLiveEntities] = useState<Entity[]>([])
  const [liveRelations, setLiveRelations] = useState<Relation[]>([])

  const modeKey = `diplomacy_${mode}`

  // --- 1. Load State From Backend ---
  useEffect(() => {
    if (!worldId) return

    let isMounted = true
    setIsLoadingLayout(true)
    setIsPhysicsSettling(true)

    Promise.all([
      entitiesApi.getAll(worldId),
      relationsApi.getAll(worldId)
    ]).then(([entities, relations]) => {
      if (!isMounted) return
      setLiveEntities(entities)
      setLiveRelations(relations)

      // Helper: Build the deterministic starting graph if no state exists
      const buildInitialGraph = () => {
        let generatedNodes: Node[] = []
        let newEdges: Edge[] = []
        
        const visibleEntities = entities.filter(e => {
          if (!['group', 'character'].includes(e.type?.toLowerCase() || '')) return false
          
          const kind = (e.metadata_?.kind || '').toLowerCase()
          if (mode === 'MIXED') return true
          if (mode === 'HOUSES' && (kind.includes('house') || kind.includes('family'))) return true
          if (mode === 'COUNTRIES' && (kind.includes('country') || kind.includes('kingdom') || kind.includes('empire') || kind.includes('state'))) return true
          if (mode === 'FACTIONS' && (kind.includes('faction') || kind.includes('organization') || kind.includes('order') || kind.includes('guild'))) return true
          return false
        })

        const visibleIds = new Set(visibleEntities.map(e => e.id))
        const parentContainerNodes: Node[] = []
        const generatedParentIds = new Set<string>()

        if (isGroupingEnabled) {
          visibleEntities.forEach(e => {
            if (e.parent_id && !generatedParentIds.has(e.parent_id)) {
              const parentEntity = entities.find(pe => pe.id === e.parent_id)
              if (parentEntity) {
                const groupId = `group_${parentEntity.id}`
                parentContainerNodes.push({
                  id: groupId,
                  type: 'groupContainer',
                  position: { x: Math.random() * 400, y: Math.random() * 400 },
                  data: { name: parentEntity.name, isPinned: false },
                  style: { width: 400, height: 400 },
                  draggable: true,
                })
                generatedParentIds.add(parentEntity.id)
              }
            }
          })
        }
        
        generatedNodes.push(...parentContainerNodes)

        visibleEntities.forEach(e => {
          let componentType = 'pill'
          const kind = (e.metadata_?.kind || '').toLowerCase()
          if (kind.includes('house') || kind.includes('family')) componentType = 'shield'
          if (kind.includes('country') || kind.includes('kingdom') || kind.includes('empire') || kind.includes('state')) componentType = 'hex'
          if (kind.includes('organization') || kind.includes('order') || kind.includes('guild') || kind.includes('faction')) componentType = 'square'

          const rfNode: Node = {
            id: e.id,
            type: componentType,
            position: { x: Math.random() * 600, y: Math.random() * 600 },
            data: { ...e, isPinned: false },
            draggable: true,
          }

          if (isGroupingEnabled && e.parent_id && generatedParentIds.has(e.parent_id)) {
            rfNode.parentNode = `group_${e.parent_id}`
            rfNode.extent = 'parent'
            rfNode.position = { x: 50 + Math.random() * 100, y: 50 + Math.random() * 100 }
          }

          generatedNodes.push(rfNode)
        })

        relations.forEach(r => {
          if (visibleIds.has(r.source_id) && visibleIds.has(r.target_id)) {
            const relType = r.type || 'neutral'
            const isStructural = ['vassalage', 'occupation', 'dependency'].includes(relType)
            newEdges.push({
              id: r.id,
              source: r.source_id,
              target: r.target_id,
              type: isStructural ? 'structural' : 'diplomatic',
              data: { type: relType, label: relType.replace('_', ' ') },
              interactionWidth: 20,
            })
          }
        })

        return { nodes: generatedNodes, edges: newEdges, viewport: { x: 0, y: 0, zoom: 1 } }
      }

      graphViewsApi.get(worldId, modeKey).then((savedView) => {
        if (!isMounted) return
        
        const { viewport, isGroupingEnabled: savedGrouping, nodes: savedNodes } = savedView.layout_data
        
        const baseGraph = buildInitialGraph()
        
        const restoredNodes = baseGraph.nodes.map(n => {
          const savedN = savedNodes.find((sn: any) => sn.id === n.id)
          if (savedN) {
            return { ...n, position: { x: savedN.x, y: savedN.y }, data: { ...n.data, isPinned: true } }
          }
          return n
        })

        if (savedGrouping !== undefined) setIsGroupingEnabled(savedGrouping)
        
        setNodes(restoredNodes)
        setEdges(baseGraph.edges)
        setViewport(viewport || { x: 0, y: 0, zoom: 1 })
        setIsLoadingLayout(false)
        
      }).catch((err) => {
        if (!isMounted) return
        const initial = buildInitialGraph()
        setNodes(initial.nodes)
        setEdges(initial.edges)
        setViewport(initial.viewport)
        setIsLoadingLayout(false)
      })

    }).catch(err => {
      console.error("Failed to load live graph data", err)
      setIsLoadingLayout(false)
    })

    return () => { isMounted = false }
  }, [worldId, mode, setViewport, setNodes, setEdges, isGroupingEnabled])

  // --- 2. Save State Logic ---
  const saveTimeoutRef = useRef<NodeJS.Timeout>()
  const [isSaving, setIsSaving] = useState(false)

  // Memoized actual save call
  const triggerSave = useCallback(() => {
    if (!worldId || isLoadingLayout) return
    setIsSaving(true)
    
    const viewport = getViewport()
    const layout_data = {
      viewport,
      isGroupingEnabled,
      nodes: nodes.map(n => ({
        id: n.id,
        x: n.position.x,
        y: n.position.y,
        isPinned: !!n.data?.isPinned
      }))
    }
    
    graphViewsApi.upsert(worldId, modeKey, layout_data)
      .finally(() => setIsSaving(false))
  }, [worldId, modeKey, getViewport, isGroupingEnabled, nodes, isLoadingLayout])

  // Debounced save for viewport changes or physics settling
  const debouncedSave = useCallback(() => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => {
      triggerSave()
    }, 1500)
  }, [triggerSave])

  // Save on Drag Stop
  const onNodeDragStop: NodeDragHandler = useCallback((_, node) => {
    setNodes((nds) => {
      const newNodes = nds.map((n) => n.id === node.id ? { ...n, data: { ...n.data, isPinned: true } } : n)
      return newNodes
    })
    triggerSave() // Immediate save on drag stop
  }, [setNodes, triggerSave])

  // Save on group toggle
  useEffect(() => {
    if (!isLoadingLayout) triggerSave()
  }, [isGroupingEnabled, triggerSave, isLoadingLayout])

  // Track viewport changes
  const onMoveEnd = useCallback(() => {
    debouncedSave()
  }, [debouncedSave])

  // Physics Layout calculation hook
  useForceLayout(nodes, edges, setNodes, { iterations: 150 }, () => {
    setIsPhysicsSettling(false)
    setTimeout(() => {
      fitView({ padding: 0.3, duration: 800 })
    }, 50)
    triggerSave()
  })

  // Memoize types
  const nodeTypes = useMemo(() => ({
    shield: ShieldNode,
    hex: HexNode,
    pill: PillNode,
    square: SquareNode,
    groupContainer: GroupContainerNode,
  }), [])

  const edgeTypes = useMemo(() => ({
    diplomatic: DiplomaticEdge,
    structural: StructuralEdge,
  }), [])

  // Interaction
  const onNodeClick = useCallback((_, node: Node) => {
    setSelectedEdge(null); setSelectedNode(node)
  }, [])
  const onEdgeClick = useCallback((_, edge: Edge) => {
    setSelectedNode(null); setSelectedEdge(edge)
  }, [])
  const onPaneClick = useCallback(() => {
    setSelectedNode(null); setSelectedEdge(null)
  }, [])

  const onConnect = useCallback((connection: Connection) => {
    const newEdgeId = `new_${Date.now()}`
    const newEdge: Edge = {
      id: newEdgeId,
      source: connection.source!,
      target: connection.target!,
      type: 'diplomatic',
      data: { type: 'neutral', label: 'neutral' }
    }
    setEdges((eds) => addEdge(newEdge, eds))
    setSelectedNode(null)
    setSelectedEdge(newEdge)
  }, [setEdges])

  const unpinAll = useCallback(() => {
    setNodes((nds) => nds.map(n => ({ ...n, data: { ...n.data, isPinned: false } })))
    triggerSave()
  }, [setNodes, triggerSave])

  // --- Export Functionality ---
  const handleExportPNG = () => {
    const el = document.querySelector('.react-flow__viewport') as HTMLElement
    if (!el) return
    toPng(el, { backgroundColor: '#141414' })
      .then((dataUrl) => {
        const a = document.createElement('a')
        a.setAttribute('download', `diplomacy_${mode}.png`)
        a.setAttribute('href', dataUrl)
        a.click()
      })
      .catch((err) => console.error('PNG export failed', err))
  }

  const handleExportJSON = () => {
    const rfObject = toObject()
    
    // Construct App-Level GraphViewExport
    const exportData = {
      version: "1.0",
      type: "GraphViewExport",
      worldId: worldId,
      graphMode: modeKey,
      timestamp: new Date().toISOString(),
      viewState: {
        viewport: rfObject.viewport,
        isGroupingEnabled,
        nodes: rfObject.nodes.map(n => ({
          id: n.id,
          x: n.position.x,
          y: n.position.y,
          isPinned: !!n.data?.isPinned
        }))
      },
      graphDataSnapshot: {
        entities: liveEntities,
        relations: liveRelations
      }
    }

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2))
    const a = document.createElement('a')
    a.setAttribute('href', dataStr)
    a.setAttribute('download', `diplomacy_${mode}_state.json`)
    a.click()
  }

  if (isLoadingLayout) {
    return <div className="h-full w-full bg-[#141414] flex flex-col items-center justify-center text-gray-400 space-y-4">
      <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      <p className="font-mono text-sm tracking-widest uppercase">Loading database state...</p>
    </div>
  }

  const showBlackScreen = isPhysicsSettling && nodes.length > 0 && !nodes.every(n => n.data?.isPinned)

  return (
    <div className="flex flex-col h-full bg-[#141414] relative overflow-hidden">
      {/* Header / Toolbar */}
      <div className="p-4 border-b border-[#222] bg-[#1a1a1a] flex justify-between items-center shadow-md z-10 shrink-0">
        <div>
          <div className="flex items-center space-x-3">
            <h2 className="font-bold text-lg text-gray-100">World Canvas</h2>
            {isSaving && <span className="text-[10px] uppercase text-blue-500 font-bold flex items-center"><Save size={12} className="mr-1 animate-pulse" /> Saving</span>}
          </div>
          <p className="text-sm text-gray-400">Canonical Geopolitical Graph</p>
        </div>
        
        <div className="flex items-center space-x-6">
          <div className="flex bg-[#111] rounded border border-[#333] p-1">
            {(['HOUSES', 'COUNTRIES', 'FACTIONS', 'MIXED'] as CanvasMode[]).map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1 text-[11px] font-bold tracking-widest uppercase rounded transition-colors ${mode === m ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="h-6 w-px bg-[#333]"></div>

          <label className="flex items-center space-x-2 text-sm text-gray-300 cursor-pointer">
            <input 
              type="checkbox" 
              checked={isGroupingEnabled} 
              onChange={(e) => setIsGroupingEnabled(e.target.checked)}
              className="rounded bg-[#222] border-[#444] text-blue-600 focus:ring-0"
            />
            <span>View Grouping</span>
          </label>
          
          <button 
            onClick={unpinAll}
            className="bg-[#333] hover:bg-[#444] text-gray-200 px-3 py-1.5 rounded text-sm font-medium transition-colors"
          >
            Unpin All
          </button>

          {/* Export Actions */}
          <div className="h-6 w-px bg-[#333]"></div>
          
          <div className="flex space-x-2">
            <button 
              onClick={handleExportPNG}
              className="flex items-center bg-[#222] hover:bg-[#333] border border-[#444] text-gray-200 px-3 py-1.5 rounded text-sm font-medium transition-colors"
              title="Export PNG Visual Snapshot"
            >
              <ImageIcon size={14} className="mr-1.5" /> PNG
            </button>
            <button 
              onClick={handleExportJSON}
              className="flex items-center bg-[#222] hover:bg-[#333] border border-[#444] text-gray-200 px-3 py-1.5 rounded text-sm font-medium transition-colors"
              title="Export JSON View State"
            >
              <Download size={14} className="mr-1.5" /> JSON
            </button>
          </div>
        </div>
      </div>
      
      {/* Canvas Area */}
      <div className="flex-1 w-full relative">
        {showBlackScreen && (
          <div className="absolute inset-0 bg-[#141414] z-50 flex flex-col items-center justify-center text-gray-400 space-y-4">
            <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="font-mono text-sm tracking-widest uppercase">Calculating node physics...</p>
          </div>
        )}
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onPaneClick={onPaneClick}
          onMoveEnd={onMoveEnd}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          className="bg-[#141414]"
          style={{ width: '100%', height: '100%' }}
          minZoom={0.1}
          maxZoom={4}
        >
          <Background color="#333" gap={20} />
          <Controls className="bg-[#1e1e1e] border-[#333] fill-gray-300" />
        </ReactFlow>

        {/* Legend Overlay */}
        <div className="absolute bottom-6 left-6 bg-[#1a1a1a]/90 backdrop-blur border border-[#333] p-4 rounded-lg shadow-2xl z-10 w-48 pointer-events-none">
          <h4 className="text-[11px] font-bold tracking-widest text-gray-400 uppercase border-b border-[#333] pb-2 mb-3">Legend</h4>
          <div className="space-y-3">
            <div className="flex items-center space-x-3"><div className="w-4 h-4 bg-gray-600" style={{clipPath: 'polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%)'}}></div><span className="text-xs text-gray-300">House</span></div>
            <div className="flex items-center space-x-3"><div className="w-5 h-3 bg-blue-600" style={{clipPath: 'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)'}}></div><span className="text-xs text-gray-300">Country/Bloc</span></div>
            <div className="flex items-center space-x-3"><div className="w-5 h-3 bg-purple-500 rounded-full"></div><span className="text-xs text-gray-300">Faction</span></div>
            <div className="flex items-center space-x-3"><div className="w-4 h-4 bg-yellow-500 rounded-sm"></div><span className="text-xs text-gray-300">Organization</span></div>
            
            <div className="pt-2 border-t border-[#333] space-y-2">
              <div className="flex items-center space-x-2"><div className="w-6 h-1 bg-green-500"></div><span className="text-xs text-gray-300">Alliance</span></div>
              <div className="flex items-center space-x-2"><div className="w-6 h-1 bg-red-500 border border-dashed border-red-500"></div><span className="text-xs text-gray-300">Hostility</span></div>
              <div className="flex items-center space-x-2"><div className="w-6 h-0.5 bg-gray-500"></div><span className="text-xs text-gray-300">Structural</span></div>
            </div>
          </div>
        </div>

        {/* Right-Side Inspector Drawer */}
        <RelationInspector 
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          nodes={nodes}
          edges={edges}
          liveRelations={liveRelations}
          onClose={() => { setSelectedNode(null); setSelectedEdge(null) }}
          onRelationsChanged={() => {
            // Trigger a refetch or reload if needed. The queryClient invalidation in RelationInspector handles it.
            // A simple way to force reload is to just call entitiesApi/relationsApi again, 
            // but the queryClient will re-render components using useQuery.
            // Since DiplomacyWeb manually fetches in useEffect, we might want to trigger a refresh.
          }}
        />
      </div>
    </div>
  )
}

export function DiplomacyWeb() {
  return (
    <ReactFlowProvider>
      <DiplomacyWebContent />
    </ReactFlowProvider>
  )
}
