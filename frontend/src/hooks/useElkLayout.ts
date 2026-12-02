import { useCallback } from 'react'
import ELK from 'elkjs/lib/elk.bundled.js'
import { Node, Edge } from 'reactflow'

const elk = new ELK()

// ELK Options configured for strict hierarchical top-down layout
const defaultOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.spacing.nodeNode': '60',
  'elk.layered.spacing.nodeNodeBetweenLayers': '80',
}

export function useElkLayout() {
  const getLayoutedElements = useCallback(async (nodes: Node[], edges: Edge[], options = {}) => {
    const layoutOptions = { ...defaultOptions, ...options }
    
    const graph = {
      id: 'root',
      layoutOptions,
      children: nodes.map((node) => ({
        ...node,
        // ELK needs explicit dimensions. Defaulting to our FamilyNode size
        width: node.width || 224, 
        height: node.height || 64,
      })),
      edges: edges.map((edge) => ({
        id: edge.id,
        sources: [edge.source],
        targets: [edge.target],
      })),
    }

    try {
      const layoutedGraph = await elk.layout(graph)
      
      // Map ELK positions back to React Flow nodes
      const layoutedNodes = nodes.map((node) => {
        const elkNode = layoutedGraph.children?.find((n) => n.id === node.id)
        if (elkNode && elkNode.x !== undefined && elkNode.y !== undefined) {
          // React Flow's position is the top-left corner
          return {
            ...node,
            position: { x: elkNode.x, y: elkNode.y },
          }
        }
        return node
      })

      return { nodes: layoutedNodes, edges }
    } catch (error) {
      console.error('ELK Layout Error:', error)
      return { nodes, edges }
    }
  }, [])

  return { getLayoutedElements }
}
