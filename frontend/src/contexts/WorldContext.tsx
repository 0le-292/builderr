import React, { createContext, useContext, useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { worldsApi, World } from '../api/worlds'
import { Loader2, AlertCircle } from 'lucide-react'

interface WorldContextType {
  world: World | null
  loading: boolean
  error: string | null
}

const WorldContext = createContext<WorldContextType>({
  world: null,
  loading: true,
  error: null
})

export const useWorld = () => useContext(WorldContext)

export const WorldProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { worldId: slug } = useParams<{ worldId: string }>()
  const navigate = useNavigate()
  const [world, setWorld] = useState<World | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!slug) {
      setLoading(false)
      return
    }

    const fetchWorld = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await worldsApi.getBySlug(slug)
        setWorld(data)
      } catch (err: any) {
        if (!err.response) {
          setError('Backend is offline. Please start Docker and run migrations.')
        } else if (err.response.status === 404) {
          // Redirect back to dashboard if slug is invalid
          navigate('/')
        } else {
          setError('Failed to load world context.')
        }
      } finally {
        setLoading(false)
      }
    }

    fetchWorld()
  }, [slug])

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0a0a0a] text-gray-400">
        <Loader2 className="animate-spin mr-2" /> Resolving world...
      </div>
    )
  }

  if (error || !world) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-[#0a0a0a] text-red-500">
        <AlertCircle size={48} className="mb-4" />
        <h2 className="text-xl font-bold mb-2">Error Loading World</h2>
        <p className="text-gray-400">{error || 'Unknown error'}</p>
      </div>
    )
  }

  return (
    <WorldContext.Provider value={{ world, loading, error }}>
      {children}
    </WorldContext.Provider>
  )
}
