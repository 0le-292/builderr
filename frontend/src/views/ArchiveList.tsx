import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { 
  DndContext, useDraggable, useDroppable, DragEndEvent, DragStartEvent, DragOverlay,
  useSensor, useSensors, PointerSensor
} from '@dnd-kit/core'
import { 
  Folder, FolderOpen, FileText, User, MapPin, Shield, 
  Calendar, Box, Dna, Lightbulb, Gem, Search, Plus, FolderPlus, AlertCircle
} from 'lucide-react'
import { entitiesApi, Entity, EntityCreate, NodeKind } from '../api/entities'
import { useWorld } from '../contexts/WorldContext'

export const typeIcons: Record<string, any> = {
  character: User,
  location: MapPin,
  group: Shield,
  event: Calendar,
  item: Box,
  species: Dna,
  concept: Lightbulb,
  resource: Gem,
  document: FileText,
  generic: FileText,
}

// Separate component for Tree Nodes to handle hooks safely
function TreeNode({ 
  node, 
  depth, 
  isExpanded, 
  onToggle, 
  onNavigate, 
  childrenNodes 
}: { 
  node: Entity, 
  depth: number, 
  isExpanded: boolean, 
  onToggle: (id: string) => void, 
  onNavigate: (slug: string) => void,
  childrenNodes: React.ReactNode
}) {
  const isFolder = node.node_kind === 'folder'
  
  const { attributes, listeners, setNodeRef: setDraggableRef, isDragging } = useDraggable({
    id: node.id,
    data: { node }
  })
  
  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: node.id,
    data: { node },
    disabled: !isFolder // Only folders can accept drops
  })

  // Combine refs using a callback
  const setRefs = (el: HTMLElement | null) => {
    setDraggableRef(el)
    setDroppableRef(el)
  }

  const Icon = isFolder 
    ? (isExpanded ? FolderOpen : Folder) 
    : (node.type ? (typeIcons[node.type.toLowerCase()] || FileText) : FileText)

  return (
    <div className="w-full">
      <div 
        ref={setRefs}
        {...attributes}
        {...listeners}
        className={`flex items-center px-4 py-2 cursor-pointer transition-colors text-gray-300 tap-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500
          ${isDragging ? 'opacity-30 bg-[#222]' : 'hover:bg-[#222] hover:text-white'}
          ${isOver ? 'ring-2 ring-blue-500 bg-blue-900/20' : ''}
        `}
        style={{ paddingLeft: `${(depth * 16) + 16}px` }}
        onClick={(e) => {
          // Prevent drag click from firing if we are just clicking
          if (e.defaultPrevented) return
          if (isFolder) onToggle(node.id)
          else onNavigate(node.slug)
        }}
      >
        <Icon size={16} className={`mr-3 shrink-0 ${isFolder ? 'text-blue-400' : 'text-gray-500'}`} />
        <span className="text-sm font-medium flex-1 truncate select-none">{node.name}</span>
      </div>
      
      {isFolder && isExpanded && (
        <div className="w-full">
          {childrenNodes}
        </div>
      )}
    </div>
  )
}

export function ArchiveList() {
  const { world } = useWorld()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [entities, setEntities] = useState<Entity[]>([])
  const [loading, setLoading] = useState(true)
  
  // Drag State
  const [activeId, setActiveId] = useState<string | null>(null)
  
  // Configure sensors to distinguish clicks from drags
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5, // Requires 5px movement before drag starts
      },
    })
  )

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createMode, setCreateMode] = useState<NodeKind>('article')
  const [newArticleTitle, setNewArticleTitle] = useState('')
  const [newArticleType, setNewArticleType] = useState('character')
  const [newArticleParentId, setNewArticleParentId] = useState<string>('')
  const [createError, setCreateError] = useState<string | null>(null)

  // Tree State
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (world) {
      loadEntities()
    }
  }, [world])

  const loadEntities = async () => {
    if (!world) return
    try {
      const data = await entitiesApi.getAll(world.id)
      setEntities(data)
    } catch (e) {
      console.error('Failed to load entities', e)
    } finally {
      setLoading(false)
    }
  }

  // Handle Drag and Drop
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string)
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)

    if (!over) return // Dropped nowhere
    if (active.id === over.id) return // Dropped on itself

    const activeNode = active.data.current?.node as Entity
    const newParentId = over.id === 'root' ? null : (over.id as string)

    // Check if newParentId is same as current
    if (activeNode.parent_id === newParentId) return

    // Prevent cyclic drops (dropping a folder into itself or its descendant)
    if (newParentId !== null) {
      let currentParent = entities.find(e => e.id === newParentId)
      while (currentParent) {
        if (currentParent.id === active.id) {
          console.warn('Cannot drop a folder into its own descendant.')
          return
        }
        currentParent = entities.find(e => e.id === currentParent?.parent_id)
      }
    }

    // Optimistic UI Update
    const previousEntities = [...entities]
    setEntities(entities.map(e => {
      if (e.id === active.id) {
        return { ...e, parent_id: newParentId }
      }
      return e
    }))

    // Automatically expand the target folder if we dropped into one
    if (newParentId) {
      setExpandedFolders(prev => new Set(prev).add(newParentId))
    }

    // Backend Persistence
    try {
      await entitiesApi.updateParent(active.id as string, newParentId)
      if (world) queryClient.invalidateQueries({ queryKey: ['metrics', world.id] })
    } catch (e) {
      console.error('Failed to move item', e)
      // Rollback on failure
      setEntities(previousEntities)
    }
  }

  // --- Render Helpers ---

  const openCreateModal = (mode: NodeKind) => {
    setCreateMode(mode)
    setNewArticleTitle('')
    setNewArticleParentId('')
    setCreateError(null)
    setShowCreateModal(true)
  }

  const handleCreate = async () => {
    if (!newArticleTitle || !world) return
    setCreateError(null)

    const baseSlug = newArticleTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const slug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`
    
    const payload: EntityCreate = {
      world_id: world.id,
      name: newArticleTitle,
      slug: slug,
      node_kind: createMode,
      type: createMode === 'folder' ? null : newArticleType,
      parent_id: newArticleParentId || null,
      metadata_: createMode === 'folder' ? undefined : {
        kind: 'generic',
        roles: [newArticleType],
        essential: { status: 'Alive' },
        identity: {},
        description: {},
        capabilities: {},
        narrative: {}
      }
    }

    try {
      const newEntity = await entitiesApi.create(payload)
      if (world) queryClient.invalidateQueries({ queryKey: ['metrics', world.id] })
      setShowCreateModal(false)
      setNewArticleTitle('')
      loadEntities()
      
      if (createMode === 'article') {
        navigate(`/w/${world.slug}/archive/${newEntity.slug}`)
      } else {
        if (newArticleParentId) {
          setExpandedFolders(prev => new Set(prev).add(newArticleParentId))
        }
      }
    } catch (e: any) {
      console.error('Create failed', e)
      if (!e.response) setCreateError('Network error: Could not reach backend.')
      else if (e.response.status === 422) setCreateError('Validation error: Please check your input fields.')
      else setCreateError(`Server error: ${e.response.status}`)
    }
  }

  const toggleFolder = (id: string) => {
    const newSet = new Set(expandedFolders)
    if (newSet.has(id)) newSet.delete(id)
    else newSet.add(id)
    setExpandedFolders(newSet)
  }

  const buildTree = (parentId: string | null): Entity[] => {
    return entities.filter(e => e.parent_id === parentId)
  }

  const renderTreeNodes = (nodes: Entity[], depth = 0): React.ReactNode => {
    const sorted = [...nodes].sort((a, b) => {
      if (a.node_kind !== b.node_kind) return a.node_kind === 'folder' ? -1 : 1
      return a.name.localeCompare(b.name)
    })

    return sorted.map(node => (
      <TreeNode
        key={node.id}
        node={node}
        depth={depth}
        isExpanded={expandedFolders.has(node.id)}
        onToggle={toggleFolder}
        onNavigate={(s) => navigate(`/w/${world?.slug}/archive/${s}`)}
        childrenNodes={renderTreeNodes(buildTree(node.id), depth + 1)}
      />
    ))
  }

  const rootNodes = buildTree(null)

  // Root Droppable Area Component
  const RootDropArea = () => {
    const { setNodeRef, isOver } = useDroppable({ id: 'root' })
    return (
      <div 
        ref={setNodeRef} 
        className={`w-full py-8 mt-4 border-2 border-dashed rounded-lg transition-colors flex items-center justify-center text-sm
          ${isOver ? 'border-blue-500 bg-blue-900/20 text-blue-400' : 'border-transparent text-transparent'}
        `}
      >
        Drop here to move to Root Level
      </div>
    )
  }

  const activeEntity = activeId ? entities.find(e => e.id === activeId) : null

  return (
    <div className="h-full bg-[#111] border-r border-[#222] flex flex-col relative w-64 shrink-0">
      <div className="p-4 border-b border-[#222]">
        <h2 className="font-bold text-gray-200 mb-4 text-lg">World Archive</h2>
        
        <div className="relative mb-4">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input 
            type="text" 
            placeholder="Search archive..." 
            className="w-full bg-[#1a1a1a] border border-[#2a2a2a] text-sm text-gray-300 rounded-lg pl-9 pr-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 transition-colors"
          />
        </div>

        <div className="flex space-x-2">
          <button 
            onClick={() => openCreateModal('article')}
            className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-medium py-2 rounded-lg flex items-center justify-center transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <Plus size={16} className="mr-1" /> Article
          </button>
          <button 
            onClick={() => openCreateModal('folder')}
            className="bg-[#1a1a1a] hover:bg-[#2a2a2a] border border-[#2a2a2a] text-gray-300 font-medium px-3 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            title="New Folder"
          >
            <FolderPlus size={16} />
          </button>
        </div>
      </div>

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="flex-1 overflow-y-auto py-2 scrollbar-thin scrollbar-thumb-[#333]">
          {loading ? (
            <div className="p-4 text-sm text-gray-500 text-center">Loading archive...</div>
          ) : rootNodes.length === 0 ? (
            <div className="p-4 text-sm text-gray-500 text-center">Archive is empty.</div>
          ) : (
            <>
              {renderTreeNodes(rootNodes)}
              <RootDropArea />
            </>
          )}
        </div>

        {/* Drag Overlay for smooth visual feedback */}
        <DragOverlay>
          {activeEntity ? (
            <div className="flex items-center px-4 py-2 bg-[#2a2a2a] shadow-2xl rounded text-white border border-[#444] opacity-90">
              <FileText size={16} className="mr-3 text-blue-400" />
              <span className="text-sm font-medium">{activeEntity.name}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Creation Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-[#0B0F19]/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl shadow-2xl w-96 p-6 animate-in zoom-in-95">
            <h3 className="text-lg font-bold text-gray-100 mb-4">
              {createMode === 'folder' ? 'Create Category Folder' : 'Create New Article'}
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase block mb-1">
                  {createMode === 'folder' ? 'Folder Name' : 'Article Title'}
                </label>
                <input 
                  type="text" 
                  value={newArticleTitle}
                  onChange={e => setNewArticleTitle(e.target.value)}
                  className="w-full bg-[#0B0F19] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                  placeholder={createMode === 'folder' ? "e.g. History & Lore" : "e.g. The Iron Throne"}
                  autoFocus
                />
              </div>

              {createMode === 'article' && (
                <div>
                  <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase block mb-1">Type</label>
                  <select 
                    value={newArticleType}
                    onChange={e => setNewArticleType(e.target.value)}
                    className="w-full bg-[#0B0F19] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                  >
                    <option value="character">Character</option>
                    <option value="location">Location</option>
                    <option value="group">Group / Faction</option>
                    <option value="event">Event</option>
                    <option value="item">Item / Relic</option>
                    <option value="species">Species</option>
                    <option value="concept">Concept / Religion</option>
                    <option value="resource">Resource</option>
                    <option value="document">Narrative Document</option>
                    <option value="generic">Generic Page</option>
                  </select>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold tracking-widest text-gray-400 uppercase block mb-1">Parent Category (Optional)</label>
                <select 
                  value={newArticleParentId}
                  onChange={e => setNewArticleParentId(e.target.value)}
                  className="w-full bg-[#0B0F19] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                >
                  <option value="">-- Root Level --</option>
                  {entities.filter(e => e.node_kind === 'folder').map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {createError && (
              <div className="mt-4 p-3 bg-red-900/30 border border-red-900/50 rounded flex items-start text-red-400 text-sm">
                <AlertCircle size={16} className="mr-2 shrink-0 mt-0.5" />
                <span>{createError}</span>
              </div>
            )}

            <div className="flex justify-end space-x-3 mt-8">
              <button 
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500/50 rounded-lg"
              >
                Cancel
              </button>
              <button 
                onClick={handleCreate}
                disabled={!newArticleTitle}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
