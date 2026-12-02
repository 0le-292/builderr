import { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { entitiesApi, Entity, EntityUpdate } from '../api/entities'
import { useWorld } from '../contexts/WorldContext'
import { mockRelations } from '../data/mockArticleData'
import { ProfileInspector } from '../components/article/ProfileInspector'
import { ProfileInfobox } from '../components/article/ProfileInfobox'
import { RelationsHub } from '../components/article/RelationsHub'
import { WikiRenderer } from '../components/article/WikiRenderer'
import { FactionRelationsTab } from '../components/article/FactionRelationsTab'
import { FactionPowerBoard } from '../components/article/FactionPowerBoard'
import { Save, Share2, MoreHorizontal, AlertCircle, Loader2, Check, Edit3, Eye, ArrowLeft, Trash2 } from 'lucide-react'
import { useLocation, useNavigate, Link } from 'react-router-dom'

export function ArticleView() {
  const { world } = useWorld()
  const { slug } = useParams<{ slug: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [allEntities, setAllEntities] = useState<Entity[]>([])
  const [article, setArticle] = useState<Entity | null>(null)
  const [loading, setLoading] = useState(true)
  
  // View/Edit Mode State
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  
  // Faction Workspace Tabs
  const [activeTab, setActiveTab] = useState<'overview' | 'diplomacy' | 'powerboard'>('overview')
  
  // Dropdown & Modals
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Editor State
  const [content, setContent] = useState('')
  const [metadata, setMetadata] = useState<any>({})
  const [isDirty, setIsDirty] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  
  // Save State
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle')
  const saveTimeoutRef = useRef<NodeJS.Timeout>()

  useEffect(() => {
    if (world && slug) {
      loadArticle()
    }
  }, [world, slug])

  // React to tab query param changes
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get('tab')
    if (tab === 'powerboard' || tab === 'diplomacy' || tab === 'overview') {
      setActiveTab(tab)
    }
  }, [location.search])

  const loadArticle = async () => {
    if (!world) return

    // Auto-save if there are unsaved changes on the current article before loading the new one
    if (isDirty && article) {
      try {
        setSaveStatus('saving')
        await entitiesApi.update(article.id, {
          content: content,
          metadata_: metadata
        })
      } catch (e) {
        console.error('Auto-save failed on navigation', e)
      }
    }

    setLoading(true)
    setIsDirty(false)
    try {
      const entities = await entitiesApi.getAll(world.id)
      setAllEntities(entities)
      const found = entities.find(e => e.slug === slug)
      
      if (found) {
        setArticle(found)
        setContent(found.content || '')
        setMetadata(found.metadata_ || {})
        setIsDirty(false)
        setSaveStatus('idle')
        // Default to view mode when loading a new article
        setMode('view')
        setMode('view')
        
        // Initialize tab from URL search params if present
        const params = new URLSearchParams(location.search)
        const tab = params.get('tab')
        if (tab === 'powerboard' || tab === 'diplomacy') {
          setActiveTab(tab)
        } else {
          setActiveTab('overview')
        }
        // Reset scroll position when loading a new article
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0
        }
      } else {
        setArticle(null)
      }
    } catch (e) {
      console.error('Failed to load article', e)
      setArticle(null)
    } finally {
      setLoading(false)
    }
  }

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value)
    if (!isDirty && e.target.value !== (article?.content || '')) {
      setIsDirty(true)
      setSaveStatus('idle')
    }
  }

  const handleMetadataChange = (newMetadata: any) => {
    setMetadata(newMetadata)
    setIsDirty(true)
    setSaveStatus('idle')
  }

  const handleSave = async () => {
    if (!article || !isDirty) return

    setSaveStatus('saving')
    try {
      const updatePayload: EntityUpdate = {
        content: content,
        metadata_: metadata
      }
      
      const updated = await entitiesApi.update(article.id, updatePayload)
      setArticle(updated)
      setIsDirty(false)
      setSaveStatus('success')
      
      if (world) {
        queryClient.invalidateQueries({ queryKey: ['metrics', world.id] })
      }
      
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = setTimeout(() => {
        setSaveStatus('idle')
      }, 2000)

    } catch (e) {
      console.error('Save failed', e)
      setSaveStatus('error')
    }
  }

  const toggleMode = () => {
    if (mode === 'edit' && isDirty) {
      if (!window.confirm("You have unsaved changes. Discard them and switch to View Mode?")) {
        return
      }
      // Revert changes
      setContent(article?.content || '')
      setMetadata(article?.metadata_ || {})
      setIsDirty(false)
      setSaveStatus('idle')
    }
    setMode(mode === 'view' ? 'edit' : 'view')
  }

  const handleDelete = async () => {
    if (!article) return
    setIsDeleting(true)
    try {
      await entitiesApi.delete(article.id)
      setIsDeleteModalOpen(false)
      if (world) queryClient.invalidateQueries({ queryKey: ['metrics', world.id] })
      navigate(`/w/${world?.slug}/archive`)
    } catch (e) {
      console.error('Failed to delete article', e)
      alert('Failed to delete article.')
    } finally {
      setIsDeleting(false)
    }
  }

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  if (loading) {
    return <div className="p-8 text-gray-500 flex items-center justify-center h-full"><Loader2 className="animate-spin mr-2" /> Loading archive entry...</div>
  }

  if (!article) {
    return <div className="p-8 text-red-500 flex items-center"><AlertCircle className="mr-2" /> Article not found or connection lost.</div>
  }

  const profileData = {
    ...article,
    metadata_: metadata
  }

  return (
    <div className="flex h-full w-full bg-[#0B0F19] overflow-hidden">
      
      {/* Main Narrative Body (Left Side) */}
      <div ref={scrollContainerRef} className="flex-1 flex flex-col h-full overflow-y-auto relative scrollbar-thin scrollbar-thumb-[#333]">
        
        {/* Top Action Bar */}
        <div className="sticky top-0 z-20 flex justify-between items-center px-8 py-4 bg-[#0B0F19]/90 backdrop-blur border-b border-[#2a2a2a]">
          <div className="flex flex-col">
            <div className="text-sm text-gray-400 flex items-center mb-1">
              {article.parent_id && allEntities.find(e => e.id === article.parent_id) ? (
                <Link 
                  to={`/w/${world.slug}/archive/${allEntities.find(e => e.id === article.parent_id)?.slug}?tab=powerboard`} 
                  className="flex items-center text-blue-400 hover:text-blue-300 mr-4 transition-colors font-medium border-r border-[#333] pr-4"
                >
                  <ArrowLeft size={14} className="mr-1" /> Back to {allEntities.find(e => e.id === article.parent_id)?.name}
                </Link>
              ) : null}
              {mode === 'edit' ? 'Editing' : 'Viewing'} <span className="text-gray-200 font-medium ml-1 mr-3">{article.name}</span>
              {isDirty && <span className="w-2 h-2 rounded-full bg-yellow-500" title="Unsaved changes" />}
            </div>
            
            {article.type?.toLowerCase() === 'group' && mode === 'view' && (
              <div className="flex space-x-4 mt-1">
                <button 
                  onClick={() => setActiveTab('overview')}
                  className={`text-xs font-bold uppercase tracking-widest pb-1 border-b-2 transition-colors ${activeTab === 'overview' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                >
                  Overview
                </button>
                <button 
                  onClick={() => setActiveTab('diplomacy')}
                  className={`text-xs font-bold uppercase tracking-widest pb-1 border-b-2 transition-colors ${activeTab === 'diplomacy' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                >
                  Relations & Diplomacy
                </button>
                <button 
                  onClick={() => setActiveTab('powerboard')}
                  className={`text-xs font-bold uppercase tracking-widest pb-1 border-b-2 transition-colors ${activeTab === 'powerboard' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                >
                  Power Board
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center space-x-2">
            
            <button 
              onClick={toggleMode}
              className={`flex items-center px-3 py-1.5 rounded-lg transition-colors text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 ${
                mode === 'edit' ? 'bg-[#1a1a1a] text-blue-400 border border-blue-900/50' : 'bg-[#1a1a1a] text-gray-300 hover:bg-[#222]'
              }`}
            >
              {mode === 'edit' ? <Eye size={14} className="mr-2" /> : <Edit3 size={14} className="mr-2" />}
              {mode === 'edit' ? 'View Mode' : 'Edit Article'}
            </button>

            <button className="p-2 text-gray-400 hover:text-white transition-colors rounded-lg hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 ml-2">
              <Share2 size={16} />
            </button>
            <div className="relative">
              <button 
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-2 text-gray-400 hover:text-white transition-colors rounded-lg hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                <MoreHorizontal size={16} />
              </button>
              {isMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-48 bg-[#1a1a1a] border border-[#333] rounded-lg shadow-xl z-50 overflow-hidden py-1 animate-in slide-in-from-top-2">
                    <button 
                      onClick={() => { setIsMenuOpen(false); setIsDeleteModalOpen(true); }}
                      className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors flex items-center"
                    >
                      <Trash2 size={14} className="mr-2" /> Delete Article
                    </button>
                  </div>
                </>
              )}
            </div>
            
            {mode === 'edit' && (
              <button 
                onClick={handleSave}
                disabled={!isDirty && saveStatus !== 'error'}
                className={`flex items-center px-4 py-2 rounded-lg transition-colors text-sm font-semibold ml-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400
                  ${saveStatus === 'saving' ? 'bg-blue-600/50 cursor-wait text-white' : ''}
                  ${saveStatus === 'success' ? 'bg-green-600 hover:bg-green-500 text-white' : ''}
                  ${saveStatus === 'error' ? 'bg-red-600 hover:bg-red-500 text-white' : ''}
                  ${saveStatus === 'idle' ? (isDirty ? 'bg-blue-600 hover:bg-blue-500 text-white' : 'bg-[#1a1a1a] text-gray-500 cursor-not-allowed') : ''}
                `}
              >
                {saveStatus === 'saving' && <Loader2 size={14} className="mr-2 animate-spin" />}
                {saveStatus === 'success' && <Check size={14} className="mr-2" />}
                {saveStatus === 'error' && <AlertCircle size={14} className="mr-2" />}
                {saveStatus === 'idle' && <Save size={14} className="mr-2" />}
                {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'success' ? 'Saved' : saveStatus === 'error' ? 'Retry Save' : 'Save'}
              </button>
            )}
          </div>
        </div>

        {/* Content Area */}
        {mode === 'view' ? (
          <div className="flex-1 w-full flex flex-col h-full overflow-hidden relative">
            {activeTab === 'overview' ? (
              <div className="max-w-6xl w-full mx-auto px-8 py-12 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-[#333]">
                <div className="flex flex-col lg:flex-row gap-12">
                  {/* Main Content Column */}
                  <div className="flex-1 min-w-0">
                    <div className="mb-8 border-b border-[#2a2a2a] pb-6">
                      <h1 className="text-4xl font-bold text-gray-100 mb-2">{article.name}</h1>
                      <div className="flex items-center text-sm">
                        <span className="text-blue-400 font-medium capitalize tracking-wide">{article.type}</span>
                        {metadata.kind && (
                          <>
                            <span className="mx-2 text-gray-600">•</span>
                            <span className="text-gray-400 capitalize">{metadata.kind}</span>
                          </>
                        )}
                      </div>
                      {metadata.description?.shortSummary && (
                        <p className="mt-4 text-lg text-gray-400 leading-relaxed italic border-l-2 border-[#2a2a2a] pl-4">
                          {metadata.description.shortSummary}
                        </p>
                      )}
                    </div>

                    <div className="min-h-[300px]">
                      {content ? (
                        <WikiRenderer content={content} allEntities={allEntities} />
                      ) : (
                        <div className="text-gray-500 italic">No narrative content written yet.</div>
                      )}
                    </div>

                    {/* Relations Hub is visible in both modes, but rendered cleanly at the bottom */}
                    <RelationsHub currentArticleId={article.id} allArticles={allEntities} />
                  </div>

                  {/* Sidebar Infobox Column */}
                  <div className="w-full lg:w-80 shrink-0">
                    <div className="sticky top-8">
                      <ProfileInfobox article={profileData} allEntities={allEntities} />
                    </div>
                  </div>
                </div>
              </div>
            ) : activeTab === 'powerboard' ? (
              <div className="flex-1 w-full relative">
                 <FactionPowerBoard currentEntity={article} allEntities={allEntities} />
              </div>
            ) : (
              <div className="flex-1 w-full relative">
                 <FactionRelationsTab currentEntity={article} allEntities={allEntities} />
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-4xl w-full mx-auto px-8 py-12 flex-1 flex flex-col">
            <textarea
              value={content}
              onChange={handleContentChange}
              className="w-full flex-1 min-h-[500px] bg-transparent text-gray-200 text-lg leading-relaxed focus:outline-none resize-none font-serif placeholder-gray-700"
              placeholder="Start weaving your world..."
              spellCheck="false"
            />
            <RelationsHub currentArticleId={article.id} allArticles={allEntities} />
          </div>
        )}

      </div>

      {/* Profile Inspector (Right Side) - ONLY IN EDIT MODE */}
      {mode === 'edit' && (
        <ProfileInspector article={profileData} allEntities={allEntities} onMetadataChange={handleMetadataChange} />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && (
        <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1a1a] border border-red-900/50 rounded-xl shadow-2xl max-w-md w-full flex flex-col overflow-hidden">
            <div className="p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4 text-red-500">
                <Trash2 size={24} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Delete this article?</h3>
              <p className="text-gray-400 text-sm leading-relaxed">
                Are you sure you want to delete <strong>{article.name}</strong>? This will permanently remove its narrative content, metadata, and all relationships tied to it. This action cannot be undone.
              </p>
            </div>
            <div className="p-4 border-t border-[#333] flex justify-end space-x-3 bg-[#111]">
              <button 
                onClick={() => setIsDeleteModalOpen(false)} 
                className="px-4 py-2 text-gray-400 hover:text-white text-sm font-medium transition-colors"
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button 
                onClick={handleDelete} 
                disabled={isDeleting} 
                className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-sm font-medium rounded transition-colors flex items-center"
              >
                {isDeleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
