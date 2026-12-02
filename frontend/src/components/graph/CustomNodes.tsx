import { memo } from 'react'
import { Handle, Position, NodeProps } from 'reactflow'
import { Plus, Minus } from 'lucide-react'

// --- Existing FamilyNode for Family Tree (Kept intact) ---
export const FamilyNode = memo(({ data, isConnectable }: NodeProps) => {
  const { name, lifespan, isDeceased, hasChildren, isExpanded, onToggleExpand } = data

  return (
    <div className={`px-4 py-3 shadow-xl rounded-lg bg-[#1e1e1e] border-2 ${isDeceased ? 'border-red-900/50' : 'border-[#333]'} w-56 relative`}>
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} className="w-2 h-2 bg-nexus-blue border-none" />
      
      <div className="flex items-center space-x-3">
        <div className="w-10 h-10 rounded-full bg-[#111] border border-[#333] flex items-center justify-center text-sm font-bold text-gray-300 shrink-0">
          {name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-bold text-sm text-gray-100 truncate">{name}</div>
          <div className="text-[10px] text-gray-500 truncate uppercase tracking-wider">{lifespan || 'Unknown'}</div>
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} className="w-2 h-2 bg-nexus-blue border-none" />
      
      {hasChildren && (
        <button 
          onClick={onToggleExpand}
          className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 bg-[#2a2a2a] border border-[#444] rounded-full flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#333] transition-colors z-10"
        >
          {isExpanded ? <Minus size={12} /> : <Plus size={12} />}
        </button>
      )}
    </div>
  )
})

// --- World Canvas Semantic Nodes ---

const BaseNodeContent = ({ data, selected }: { data: any, selected?: boolean }) => (
  <div className={`w-full h-full flex flex-col items-center justify-center text-center p-2 relative z-10 ${selected ? 'text-white' : 'text-gray-200'}`}>
    <div className="font-bold text-[11px] leading-tight line-clamp-2">{data.name}</div>
    {data.power && <div className="text-[9px] text-gray-500 uppercase tracking-widest mt-1">{data.power}</div>}
    
    {data.isPinned && (
      <div className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full shadow-md" title="Pinned" />
    )}
  </div>
)

const Handles = ({ isConnectable }: { isConnectable?: boolean }) => (
  <>
    {/* Transparent handles covering the center so lines route to the middle of the shape */}
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} className="opacity-0 w-1 h-1 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 absolute" />
    <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} className="opacity-0 w-1 h-1 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 absolute" />
  </>
)

export const ShieldNode = memo(({ data, selected, isConnectable }: NodeProps) => {
  // Houses - CSS clip path for a shield shape
  const color = data.color || '#374151'
  return (
    <div className={`w-28 h-32 relative transition-transform ${selected ? 'scale-110 drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'hover:scale-105 drop-shadow-xl'}`}>
      <div 
        className="absolute inset-0"
        style={{ 
          clipPath: 'polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%)',
          backgroundColor: color,
        }}
      >
        <div 
          className="absolute inset-[3px] bg-[#1a1a1a]"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%)' }}
        >
          <BaseNodeContent data={data} selected={selected} />
        </div>
      </div>
      <Handles isConnectable={isConnectable} />
    </div>
  )
})

export const HexNode = memo(({ data, selected, isConnectable }: NodeProps) => {
  // Countries / Blocs - CSS Hexagon
  const color = data.color || '#3b82f6'
  return (
    <div className={`w-36 h-28 relative transition-transform ${selected ? 'scale-110 drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'hover:scale-105 drop-shadow-xl'}`}>
      <div 
        className="absolute inset-0"
        style={{ 
          clipPath: 'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)',
          backgroundColor: color,
        }}
      >
        <div 
          className="absolute inset-[3px] bg-[#141414]"
          style={{ clipPath: 'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)' }}
        >
          <BaseNodeContent data={data} selected={selected} />
        </div>
      </div>
      <Handles isConnectable={isConnectable} />
    </div>
  )
})

export const PillNode = memo(({ data, selected, isConnectable }: NodeProps) => {
  // Factions / Religions
  const color = data.color || '#8b5cf6'
  return (
    <div 
      className={`w-32 h-16 rounded-full relative transition-transform flex items-center justify-center ${selected ? 'scale-110 drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'hover:scale-105 drop-shadow-xl'}`}
      style={{ backgroundColor: color }}
    >
      <div className="absolute inset-[3px] bg-[#1a1a1a] rounded-full">
        <BaseNodeContent data={data} selected={selected} />
      </div>
      <Handles isConnectable={isConnectable} />
    </div>
  )
})

export const SquareNode = memo(({ data, selected, isConnectable }: NodeProps) => {
  // Organizations / Guilds
  const color = data.color || '#eab308'
  return (
    <div 
      className={`w-28 h-20 rounded-md relative transition-transform flex items-center justify-center ${selected ? 'scale-110 drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'hover:scale-105 drop-shadow-xl'}`}
      style={{ backgroundColor: color }}
    >
      <div className="absolute inset-[3px] bg-[#1c1c1c] rounded-sm">
        <BaseNodeContent data={data} selected={selected} />
      </div>
      <Handles isConnectable={isConnectable} />
    </div>
  )
})

export const GroupContainerNode = memo(({ data, selected }: NodeProps) => {
  // Visual aggregation container for View-Layer grouping
  return (
    <div className={`w-full h-full min-w-[200px] min-h-[200px] bg-[#141414]/80 border-2 border-dashed ${selected ? 'border-white' : 'border-[#333]'} rounded-xl p-4 transition-colors`}>
      <div className="absolute -top-3 left-4 px-2 py-0.5 bg-[#222] border border-[#333] rounded text-[10px] font-bold text-gray-400 tracking-widest uppercase">
        {data.name || 'Group'}
      </div>
    </div>
  )
})
