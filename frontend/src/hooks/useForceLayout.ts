import { useEffect, useRef } from 'react'
import * as d3 from 'd3-force'
import { Node, Edge } from 'reactflow'

interface ForceOptions {
  strength?: number
  distance?: number
  iterations?: number
}

export function useForceLayout(
  nodes: Node[],
  edges: Edge[],
  setNodes: (nodes: Node[] | ((prev: Node[]) => Node[])) => void,
  options: ForceOptions = {},
  onSettled?: () => void
) {
  const simulationRef = useRef<d3.Simulation<any, any> | null>(null)

  useEffect(() => {
    // If no nodes, do nothing
    if (nodes.length === 0) return

    // Transform React Flow nodes into d3 nodes
    const d3Nodes = nodes.map(n => ({
      ...n,
      x: n.position.x || Math.random() * 500,
      y: n.position.y || Math.random() * 500,
      // If the node is marked as pinned (dragged by user), fix its position in d3
      fx: n.data?.isPinned ? n.position.x : null,
      fy: n.data?.isPinned ? n.position.y : null,
    }))

    // Transform React Flow edges into d3 links
    const d3Links = edges.map(e => ({
      source: e.source,
      target: e.target,
    }))

    // Initialize d3 simulation
    const simulation = d3.forceSimulation(d3Nodes)
      .force('charge', d3.forceManyBody().strength(options.strength || -1000))
      .force('link', d3.forceLink(d3Links).id((d: any) => d.id).distance(options.distance || 200))
      .force('center', d3.forceCenter(0, 0))
      .force('collide', d3.forceCollide().radius(70)) // Faction nodes are large
      .alphaDecay(0.05) // Speed up settling

    // Listen to tick events to update React Flow
    let currentIteration = 0
    const maxIterations = options.iterations || 300

    simulation.on('tick', () => {
      currentIteration++
      if (currentIteration >= maxIterations) {
        simulation.stop()
        if (onSettled) onSettled()
        return
      }

      setNodes((currentNodes) =>
        currentNodes.map((n) => {
          const d3Node = d3Nodes.find((dn) => dn.id === n.id)
          if (!d3Node) return n
          return {
            ...n,
            position: { x: d3Node.x, y: d3Node.y },
          }
        })
      )
    })

    simulation.on('end', () => {
      if (onSettled) onSettled()
    })

    simulation.on('end', () => {
      if (onSettled) onSettled()
    })

    simulationRef.current = simulation

    return () => {
      simulation.stop()
    }
  }, [nodes.length, edges.length]) // Only re-run if graph structure changes, not on position ticks

  return simulationRef.current
}
