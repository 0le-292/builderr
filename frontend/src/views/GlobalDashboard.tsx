import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Globe, Plus, Download, Loader2, AlertCircle } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card'
import { worldsApi, World } from '../api/worlds'

export function GlobalDashboard() {
  const navigate = useNavigate()
  const [worlds, setWorlds] = useState<World[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Creation State
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newWorldName, setNewWorldName] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  // Import State
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isImporting, setIsImporting] = useState(false)

  useEffect(() => {
    loadWorlds()
  }, [])

  const loadWorlds = async () => {
    try {
      const data = await worldsApi.getAll()
      setWorlds(data)
    } catch (e: any) {
      console.error('Failed to load worlds', e)
      if (!e.response) {
        setError('Cannot connect to the backend server. Please ensure Docker is running.')
      } else {
        setError('Failed to load worlds from the database.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleCreateWorld = async () => {
    if (!newWorldName.trim()) return
    
    setIsCreating(true)
    setCreateError(null)

    // Generate a stable base slug. The backend will handle collisions (-copy) eventually, 
    // but for V1 we just send a clean slug string.
    const slug = newWorldName.toLowerCase().replace(/[^a-z0-9]+/g, '-')

    try {
      const newWorld = await worldsApi.create(newWorldName, slug)
      // Navigate immediately to the new world's archive
      navigate(`/w/${newWorld.slug}/archive`)
    } catch (e: any) {
      console.error('Failed to create world', e)
      setCreateError('An error occurred while creating the world.')
      setIsCreating(false)
    }
  }

  const handleImportClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsImporting(true)
    setError(null)
    
    try {
      const newWorld = await worldsApi.import(file)
      navigate(`/w/${newWorld.slug}/archive`)
    } catch (err: any) {
      console.error('Import failed', err)
      setError(err.response?.data?.detail || 'Failed to import world. Ensure the ZIP file is valid.')
    } finally {
      setIsImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const hasWorlds = worlds.length > 0

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center text-gray-400">
        <Loader2 className="animate-spin mb-4" size={32} />
        <p>Loading Nexus...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center p-8 overflow-auto">
      <div className="w-full max-w-5xl">
        <header className="flex justify-between items-center mb-12 border-b border-[#222] pb-4">
          <div className="flex items-center space-x-3">
            <Globe className="w-8 h-8 text-blue-500" />
            <h1 className="text-2xl font-bold text-gray-100">Worldbuilding Nexus</h1>
          </div>
          <div className="flex space-x-3 items-center">
            {isImporting && <Loader2 className="animate-spin text-blue-500" size={20} />}
            <Button variant="outline" onClick={handleImportClick} disabled={isImporting} className="text-gray-400 border-[#333] hover:text-white hover:bg-[#222]">
              <Download className="w-4 h-4 mr-2"/> Import (.zip)
            </Button>
            <Button onClick={() => setShowCreateModal(true)} disabled={isImporting}><Plus className="w-4 h-4 mr-2"/> New World</Button>
          </div>
          <input type="file" accept=".zip" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
        </header>

        {error ? (
          <div className="p-6 bg-red-900/20 border border-red-900/50 rounded-xl text-center text-red-400">
            <AlertCircle className="w-12 h-12 mx-auto mb-4" />
            <h3 className="text-lg font-bold mb-2">Connection Error</h3>
            <p>{error}</p>
          </div>
        ) : !hasWorlds ? (
          <div className="flex flex-col items-center justify-center py-24 text-center border-2 border-dashed border-[#333] rounded-xl bg-[#111]">
            <Globe className="w-16 h-16 text-gray-600 mb-6" />
            <h2 className="text-2xl font-bold text-gray-200 mb-2">No worlds found</h2>
            <p className="text-gray-400 max-w-md mb-8">
              You haven't created any worlds yet. Create your first world to start documenting your lore, characters, and diplomacy webs.
            </p>
            <div className="flex space-x-4">
              <Button onClick={() => setShowCreateModal(true)} disabled={isImporting} className="bg-blue-600 hover:bg-blue-500 text-white font-medium px-6 py-2">
                <Plus className="w-4 h-4 mr-2"/> Create World
              </Button>
              <Button variant="outline" onClick={handleImportClick} disabled={isImporting} className="text-gray-400 border-[#333] hover:text-white hover:bg-[#222]">
                <Download className="w-4 h-4 mr-2"/> Import World (.zip)
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {worlds.map(w => (
              <Link key={w.id} to={`/w/${w.slug}/archive`}>
                <Card className="hover:border-blue-500 transition-colors cursor-pointer h-full bg-[#111] border-[#222]">
                  <CardHeader>
                    <CardTitle className="text-gray-200">{w.name}</CardTitle>
                    <CardDescription className="text-gray-500">Updated {new Date(w.updated_at).toLocaleDateString()}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-gray-400">
                      {/* Placeholder until description is added to world schema */}
                      A structured lore repository.
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Create World Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-[#161616] border border-[#333] rounded-xl shadow-2xl w-[400px] p-6 animate-in zoom-in-95">
            <h3 className="text-xl font-bold text-white mb-6">Initialize New World</h3>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold tracking-widest text-gray-400 uppercase block mb-2">World Name</label>
                <input 
                  type="text" 
                  value={newWorldName}
                  onChange={e => setNewWorldName(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-[#333] rounded px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  placeholder="e.g. A Song of Ice and Fire"
                  autoFocus
                />
              </div>

              {createError && (
                <div className="p-3 bg-red-900/30 border border-red-900/50 rounded flex items-start text-red-400 text-sm">
                  <AlertCircle size={16} className="mr-2 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-3 mt-8 pt-4 border-t border-[#222]">
              <button 
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-400 hover:text-white transition-colors"
                disabled={isCreating}
              >
                Cancel
              </button>
              <button 
                onClick={handleCreateWorld}
                disabled={!newWorldName.trim() || isCreating}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold rounded shadow-lg transition-colors flex items-center"
              >
                {isCreating ? <Loader2 size={16} className="animate-spin mr-2" /> : null}
                {isCreating ? 'Initializing...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
