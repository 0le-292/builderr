import { useCallback, useMemo, useEffect, useState } from 'react'
import ReactFlow, { Background, Controls, MiniMap, useNodesState, useEdgesState, Edge, useReactFlow, ReactFlowProvider } from 'reactflow'
import { useParams } from 'react-router-dom'
import { FamilyNode } from '../../components/graph/CustomNodes'
import { useElkLayout } from '../../hooks/useElkLayout'

// Mock Data featuring hierarchy
const initialNodes = [
  { id: '1', type: 'family', position: { x: 0, y: 0 }, data: { name: 'Ned Stark', lifespan: '263-299 AC', isDeceased: true, hasChildren: true, isExpanded: true } },
  { id: '2', type: 'family', position: { x: 0, y: 0 }, data: { name: 'Robb Stark', lifespan: '283-299 AC', isDeceased: true, hasChildren: false } },
  { id: '3', type: 'family', position: { x: 0, y: 0 }, data: { name: 'Jon Snow', lifespan: '283 AC - Present', isDeceased: false, hasChildren: false } },
  { id: '4', type: 'family', position: { x: 0, y: 0 }, data: { name: 'Sansa Stark', lifespan: '286 AC - Present', isDeceased: false, hasChildren: false } },
]

const initialEdges: Edge[] = [
  { id: 'e1-2', source: '1', target: '2', type: 'smoothstep', style: { strokeWidth: 2, stroke: '#555' } },
  { id: 'e1-3', source: '1', target: '3', type: 'smoothstep', style: { strokeWidth: 2, strokeDasharray: '5,5', stroke: '#555' }, label: 'Secret Bastard' },
  { id: 'e1-4', source: '1', target: '4', type: 'smoothstep', style: { strokeWidth: 2, stroke: '#555' } },
]

// Separate component to handle the ELK integration so we can use ReactFlow hooks
function FamilyTreeCanvas() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [isLayingOut, setIsLayingOut] = useState(true)
  const { getLayoutedElements } = useElkLayout()
  const { fitView } = useReactFlow()

  // Node toggle expand callback
  const onToggleExpand = useCallback((nodeId: string) => {
    setNodes((nds) => nds.map(n => {
      if (n.id === nodeId) {
        return { ...n, data: { ...n.data, isExpanded: !n.data.isExpanded } }
      }
      return n
    }))
    // Triggering re-layout after expansion could be done here
  }, [setNodes])

  // Memoize custom node types
  const nodeTypes = useMemo(() => ({
    family: (props: any) => <FamilyNode {...props} data={{...props.data, onToggleExpand: () => onToggleExpand(props.id)}} />
  }), [onToggleExpand])

  useEffect(() => {
    const applyLayout = async () => {
      setIsLayingOut(true)
      const layouted = await getLayoutedElements(nodes, edges)
      setNodes(layouted.nodes)
      setEdges(layouted.edges)
      
      // We wait for React Flow to render the new positions before fitting the view
      window.requestAnimationFrame(() => {
        fitView({ padding: 0.2, duration: 800 })
        setIsLayingOut(false)
      })
    }
    
    // Only layout initially or if we force a re-layout, to prevent endless loops
    if (nodes[0]?.position.x === 0 && nodes[0]?.position.y === 0) {
      applyLayout()
    }
  }, [getLayoutedElements]) // Intentionally not tracking nodes/edges here

  return (
    <div className="flex-1 w-full relative">
      {isLayingOut && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#141414]/80 backdrop-blur-sm">
          <div className="text-nexus-blue font-bold tracking-widest uppercase animate-pulse">Calculating Hierarchy...</div>
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        className="bg-[#141414]"
        nodesDraggable={false} // Enforce generated read-only positioning
        elementsSelectable={true}
        minZoom={0.1}
      >
        <Background color="#333" gap={16} />
        <Controls className="bg-[#1e1e1e] border-[#333] fill-gray-300" />
        <MiniMap nodeStrokeColor="#3B82F6" nodeColor="#1e1e1e" maskColor="rgba(20, 20, 20, 0.7)" />
      </ReactFlow>
    </div>
  )
}

export function FamilyTree() {
  const { rootEntityId } = useParams<{ rootEntityId: string }>()

  return (
    <div className="flex flex-col h-full bg-[#141414]">
      <div className="p-4 border-b border-[#222] bg-[#1a1a1a] flex justify-between items-center shadow-md z-10">
        <div>
          <h2 className="font-bold text-lg text-gray-100">Family Tree</h2>
          <p className="text-sm text-gray-400">Root: {rootEntityId || 'House Stark'}</p>
        </div>
        <div className="flex space-x-4 text-sm text-gray-300">
          <div className="flex items-center space-x-2"><div className="w-4 h-0.5 bg-gray-500"></div><span>Legitimate</span></div>
          <div className="flex items-center space-x-2"><div className="w-4 h-0.5 bg-gray-500 border border-dashed border-gray-500"></div><span className="opacity-50">Secret</span></div>
        </div>
      </div>
      
      {/* React Flow must be wrapped in its own provider if using hooks internally, or we render it normally if wrapped higher up.
          Assuming the root App does NOT have ReactFlowProvider, we wrap it here. */}
      <ReactFlowProvider>
        <FamilyTreeCanvas />
      </ReactFlowProvider>
    </div>
  )
}
