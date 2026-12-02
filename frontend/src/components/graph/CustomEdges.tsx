import { memo } from 'react'
import { EdgeProps, getBezierPath, getStraightPath } from 'reactflow'

export const DiplomaticEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style = {},
  markerEnd,
  selected,
}: EdgeProps) => {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  // Semantic styles based on relation type
  let semanticStyle = { ...style, strokeWidth: 3, stroke: '#555' }
  let strokeDasharray = undefined

  switch (data?.type) {
    case 'alliance':
      semanticStyle.stroke = '#22c55e' // Green
      break
    case 'war':
    case 'hostility':
      semanticStyle.stroke = '#ef4444' // Red
      strokeDasharray = '5 5' // Jagged/Dashed
      break
    case 'trade':
      semanticStyle.stroke = '#eab308' // Gold
      strokeDasharray = '2 4' // Dotted
      break
    case 'neutral':
      semanticStyle.stroke = '#6b7280' // Gray
      semanticStyle.strokeWidth = 2
      break
    case 'secret':
      semanticStyle.stroke = '#a855f7' // Purple
      strokeDasharray = '5 5'
      semanticStyle.opacity = 0.4
      break
  }

  if (selected) {
    semanticStyle.stroke = '#ffffff'
    semanticStyle.strokeWidth = 4
    strokeDasharray = undefined
  }

  return (
    <>
      <path
        id={id}
        className="react-flow__edge-path transition-all duration-300"
        d={edgePath}
        markerEnd={markerEnd}
        style={{ ...semanticStyle, strokeDasharray }}
      />
      {/* Invisible thicker path for easier clicking/hovering */}
      <path
        d={edgePath}
        className="react-flow__edge-interaction"
        fill="none"
        strokeOpacity={0}
        strokeWidth={20}
      />
    </>
  )
})

export const StructuralEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  style = {},
  markerEnd,
  selected,
}: EdgeProps) => {
  // Structural relations are rigid, straight lines
  const [edgePath] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  })

  const semanticStyle = {
    ...style,
    strokeWidth: selected ? 3 : 2,
    stroke: selected ? '#fff' : '#9ca3af', // Gray/White
  }

  return (
    <>
      <path
        id={id}
        className="react-flow__edge-path transition-all duration-300"
        d={edgePath}
        markerEnd={markerEnd} // Should map to an arrow marker in the Flow config
        style={semanticStyle}
      />
      {/* Invisible thicker path for easier clicking/hovering */}
      <path
        d={edgePath}
        className="react-flow__edge-interaction"
        fill="none"
        strokeOpacity={0}
        strokeWidth={20}
      />
      {data?.label && (
        <text>
          <textPath href={`#${id}`} startOffset="50%" textAnchor="middle" fill="#9ca3af" fontSize={10} dominantBaseline="text-after-edge">
            {data.label}
          </textPath>
        </text>
      )}
    </>
  )
})
