import { useParams } from 'react-router-dom'
import { Download, Settings, Trash2, Shield, Globe } from 'lucide-react'
import { useWorld } from '../contexts/WorldContext'
import { worldsApi } from '../api/worlds'

import { Card, CardHeader, CardContent, CardTitle } from '../components/ui/Card'
import { PageHeader } from '../components/ui/Layout'

export function WorldConfiguration() {
  const { worldId } = useParams<{ worldId: string }>()
  const { world } = useWorld()
  
  const handleExport = () => {
    if (!world) return
    window.location.href = worldsApi.getExportUrl(world.id)
  }

  if (!world) {
    return <div className="p-8 text-gray-500">Loading Configuration...</div>
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#0B0F19]">
      <div className="p-8 max-w-4xl mx-auto w-full flex-1 space-y-8">
        
        <PageHeader 
          title="World Configuration" 
          description={`Manage settings, export data, and configure '${world.name}'`}
          icon={Settings}
        />

        <div className="space-y-6">
          {/* General Settings */}
          <Card>
            <CardHeader>
              <CardTitle><Globe size={14} className="mr-2" /> General Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-[11px] tracking-widest font-bold text-gray-500 uppercase block mb-2">World Name</label>
                <input 
                  type="text" 
                  value={world.name} 
                  disabled
                  className="w-full md:w-1/2 bg-[#1a1a1a] border border-[#2a2a2a] focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:outline-none text-gray-300 rounded-lg px-3 py-2 cursor-not-allowed opacity-70"
                />
              </div>
              <div>
                <label className="text-[11px] tracking-widest font-bold text-gray-500 uppercase block mb-2">World Slug</label>
                <input 
                  type="text" 
                  value={world.slug} 
                  disabled
                  className="w-full md:w-1/2 bg-[#1a1a1a] border border-[#2a2a2a] focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:outline-none text-gray-300 rounded-lg px-3 py-2 font-mono text-sm cursor-not-allowed opacity-70"
                />
              </div>
            </CardContent>
          </Card>

          {/* Backup & Export */}
          <Card>
            <CardHeader>
              <CardTitle><Download size={14} className="mr-2" /> Backup & Export</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col md:flex-row md:items-center justify-between">
              <div className="mb-4 md:mb-0">
                <h3 className="font-semibold text-gray-200">Full World Archive</h3>
                <p className="text-sm text-gray-400 max-w-md mt-1">
                  Download a complete backup of this world including all entities, relations, graph layouts, and metadata as a portable ZIP archive.
                </p>
              </div>
              <button
                onClick={handleExport}
                className="flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:outline-none whitespace-nowrap"
              >
                <Download size={16} />
                <span>Export Backup (.zip)</span>
              </button>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-red-900/30">
            <div className="bg-red-950/20 px-4 py-3 border-b border-red-900/30 flex items-center shrink-0">
              <h3 className="text-[11px] font-bold text-red-400 uppercase tracking-widest flex items-center">
                <Shield size={14} className="mr-2" /> Danger Zone
              </h3>
            </div>
            <CardContent className="bg-red-950/10 flex flex-col md:flex-row md:items-center justify-between">
              <div className="mb-4 md:mb-0">
                <h3 className="font-semibold text-gray-200">Delete World</h3>
                <p className="text-sm text-gray-400 max-w-md mt-1">
                  Permanently delete this world and all of its contents. This action cannot be undone.
                </p>
              </div>
              <button
                disabled
                className="flex items-center justify-center space-x-2 bg-red-950 text-red-400/50 px-5 py-2.5 rounded-lg text-sm font-semibold cursor-not-allowed border border-red-900/30"
              >
                <Trash2 size={16} />
                <span>Delete World</span>
              </button>
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  )
}
