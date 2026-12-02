import { useParams, Link } from 'react-router-dom'
import { Calendar, BookOpen, Clock, Loader2, Database, Network, PenTool, Hash, Activity } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useWorld } from '../contexts/WorldContext'
import { worldsApi } from '../api/worlds'

import { Card, CardHeader, CardContent, CardTitle } from '../components/ui/Card'
import { PageHeader, SectionTitle } from '../components/ui/Layout'

export function WorldDashboard() {
  const { worldId } = useParams<{ worldId: string }>()
  const { world } = useWorld()
  
  const { data: metrics, isLoading } = useQuery({
    queryKey: ['metrics', world?.id],
    queryFn: () => worldsApi.getMetrics(world!.id),
    enabled: !!world?.id
  })
  
  const timeAgo = (dateStr: string | null) => {
    if (!dateStr) return 'unknown'
    const date = new Date(dateStr)
    const now = new Date()
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000)
    
    if (diffInSeconds < 60) return `${diffInSeconds}s ago`
    const diffInMinutes = Math.floor(diffInSeconds / 60)
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`
    const diffInHours = Math.floor(diffInMinutes / 60)
    if (diffInHours < 24) return `${diffInHours}h ago`
    const diffInDays = Math.floor(diffInHours / 24)
    return `${diffInDays}d ago`
  }
  
  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#0B0F19] p-8">
      <div className="max-w-6xl mx-auto w-full space-y-8">
        
        <PageHeader 
          title={world?.name || 'World Dashboard'} 
          description="Overview of your world's entities, relationships, and recent activity."
          icon={Database}
        />

        {/* Dashboard Banner */}
        <div className="w-full h-48 md:h-64 rounded-xl overflow-hidden border border-[#2a2a2a] relative">
          <img src="/dashboard_banner.png" alt="World Banner" className="w-full h-full object-cover opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19] via-transparent to-transparent pointer-events-none" />
        </div>

        {/* Top Metrics Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader>
              <CardTitle><Hash size={14} className="mr-2 text-blue-500" /> Total Entities</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-center p-6">
              <span className="text-4xl font-bold text-gray-100">
                {isLoading ? <Loader2 className="animate-spin text-gray-600" /> : metrics?.total_entities}
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle><Network size={14} className="mr-2 text-purple-500" /> Active Relations</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-center p-6">
              <span className="text-4xl font-bold text-gray-100">
                {isLoading ? <Loader2 className="animate-spin text-gray-600" /> : metrics?.active_relations}
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle><PenTool size={14} className="mr-2 text-yellow-500" /> Needs Attention</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-center p-6">
              <span className="text-4xl font-bold text-gray-100">
                {isLoading ? <Loader2 className="animate-spin text-gray-600" /> : metrics?.draft_count}
              </span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle><Calendar size={14} className="mr-2 text-green-500" /> Recent Creations</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-center p-6">
              <span className="text-4xl font-bold text-gray-100">
                {isLoading ? <Loader2 className="animate-spin text-gray-600" /> : metrics?.recent_creations?.length || 0}
              </span>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Middle Column: Activity Feed */}
          <div className="lg:col-span-2 space-y-6">
            <SectionTitle title="Activity Feed" />
            <Card className="h-[400px]">
              <CardHeader>
                <CardTitle><Activity size={14} className="mr-2" /> Recent Activity</CardTitle>
              </CardHeader>
              <CardContent noPadding>
                {isLoading ? (
                  <div className="flex justify-center p-8"><Loader2 className="animate-spin text-gray-600" /></div>
                ) : metrics?.recent_activity?.length ? (
                  <div className="divide-y divide-[#2a2a2a]">
                    {metrics.recent_activity.map((activity, i) => (
                      <div key={i} className="p-4 flex items-start space-x-4 hover:bg-[#1a1a1a] transition-colors">
                        <div className={`mt-0.5 p-1.5 rounded-full ${
                          activity.type === 'creation' ? 'bg-green-500/10 text-green-500' :
                          activity.type === 'edit' ? 'bg-blue-500/10 text-blue-500' :
                          'bg-purple-500/10 text-purple-500'
                        }`}>
                          {activity.type === 'edit' ? <PenTool size={12} /> :
                           activity.type === 'creation' ? <BookOpen size={12} /> :
                           <Network size={12} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-200 truncate">{activity.description}</p>
                          <p className="text-xs text-gray-500 mt-1 flex items-center">
                            <Clock size={10} className="mr-1" /> {timeAgo(activity.timestamp)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center text-gray-500 text-sm">No recent activity</div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Breakdown & Connections */}
          <div className="space-y-6">
            <SectionTitle title="World Breakdown" />
            
            <Card>
              <CardHeader>
                <CardTitle>Entities by Type</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex justify-center p-4"><Loader2 className="animate-spin text-gray-600" /></div>
                ) : metrics?.entities_by_type?.length ? (
                  <div className="space-y-3">
                    {metrics.entities_by_type.map(type => (
                      <div key={type.type} className="flex justify-between items-center">
                        <span className="text-sm text-gray-300 capitalize">{type.type}</span>
                        <span className="text-xs font-mono bg-[#2a2a2a] text-gray-300 px-2 py-0.5 rounded">{type.count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-gray-500 text-center py-2">No typed entities</div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Connected</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex justify-center p-4"><Loader2 className="animate-spin text-gray-600" /></div>
                ) : metrics?.top_connected_entities?.length ? (
                  <div className="space-y-3">
                    {metrics.top_connected_entities.map(entity => (
                      <div key={entity.name} className="flex justify-between items-center">
                        <span className="text-sm text-gray-300 truncate pr-4">{entity.name}</span>
                        <span className="text-xs font-mono bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded">{entity.connections}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-sm text-gray-500 text-center py-2">No active relations</div>
                )}
              </CardContent>
            </Card>

          </div>
        </div>

      </div>
    </div>
  )
}
