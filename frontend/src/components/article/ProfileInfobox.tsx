import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { Entity } from '../../api/entities'
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card'
import { User, MapPin, Shield, Box, Sparkles, BookOpen } from 'lucide-react'

interface ProfileInfoboxProps {
  article: Entity
  allEntities?: Entity[]
}

// Helper to filter out empty strings, empty arrays, or null values
const isEmpty = (value: any) => {
  if (value === null || value === undefined || value === '') return true
  if (Array.isArray(value) && value.length === 0) return true
  return false
}

const InfoRow = ({ label, value }: { label: string, value: any }) => {
  if (isEmpty(value)) return null

  // Render arrays as comma-separated lists
  const displayValue = Array.isArray(value) ? value.join(', ') : value

  return (
    <div className="py-2 border-b border-[#2a2a2a] last:border-0 flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1 sm:gap-4">
      <span className="text-[11px] uppercase tracking-widest text-gray-500 font-semibold shrink-0">{label}</span>
      <span className="text-sm text-gray-200 text-left sm:text-right font-medium">{displayValue}</span>
    </div>
  )
}

export const EntityReference = ({ id, allEntities }: { id: string, allEntities: Entity[] }) => {
  const target = allEntities.find(e => e.id === id)
  const { worldId } = useParams<{ worldId?: string }>()
  const worldParam = worldId || ''

  if (!target) {
    return (
      <span className="text-red-400/80 border-b border-red-400/30 cursor-help" title="Entity not found or deleted">
        Unknown Entity
      </span>
    )
  }

  return (
    <Link to={`/w/${worldParam}/archive/${target.slug}`} className="text-blue-400 hover:text-blue-300 hover:underline">
      {target.name}
    </Link>
  )
}

export function ProfileInfobox({ article, allEntities = [] }: ProfileInfoboxProps) {
  const meta = article.metadata_ || {}
  const essential = meta.essential || {}
  const identity = meta.identity || {}
  const capabilities = meta.capabilities || {}
  const narrative = meta.narrative || {}

  // Helper to render references safely
  const renderRef = (id: any) => id ? <EntityReference id={id} allEntities={allEntities} /> : null

  // Check if we have anything to render at all (ignoring description which is rendered in main content usually, or we can include short fields)
  // For V1, we render everything in the infobox except large text areas.

  if (article.type?.toLowerCase() === 'character') {
    return (
      <Card className="w-full bg-[#111] border-[#222]">
        <CardHeader className="bg-[#161616]">
          <CardTitle><User size={14} className="mr-2 text-blue-400" /> Character Profile</CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          
          <div>
            <InfoRow label="Subtype (Kind)" value={meta.kind} />
            <InfoRow label="Aliases" value={essential.aliases} />
            <InfoRow label="Pronouns" value={essential.pronouns} />
            <InfoRow label="Status" value={essential.status} />
            <InfoRow label="Affiliation" value={renderRef(essential.primaryAffiliationId)} />
          </div>

          <div>
            <InfoRow label="Birth / Creation" value={identity.birthDate} />
            <InfoRow label="Origin" value={renderRef(identity.origin)} />
            <InfoRow label="Residence" value={renderRef(identity.residence)} />
          </div>

          <div>
            <InfoRow label="Skills" value={capabilities.skills} />
            <InfoRow label="Signature Items" value={capabilities.signatureItemsIds} />
          </div>

        </CardContent>
      </Card>
    )
  }

  if (article.type?.toLowerCase() === 'location') {
    return (
      <Card className="w-full bg-[#111] border-[#222]">
        <CardHeader className="bg-[#161616]">
          <CardTitle><MapPin size={14} className="mr-2 text-green-400" /> Location Profile</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <InfoRow label="Location Kind" value={meta.kind} />
          <InfoRow label="Climate" value={essential.climate} />
          <InfoRow label="Population" value={essential.population} />
          <InfoRow label="Ruling Body" value={renderRef(essential.rulingBody)} />
        </CardContent>
      </Card>
    )
  }

  if (article.type?.toLowerCase() === 'group') {
    return (
      <Card className="w-full bg-[#111] border-[#222]">
        <CardHeader className="bg-[#161616]">
          <CardTitle><Shield size={14} className="mr-2 text-purple-400" /> Faction Profile</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <InfoRow label="Group Kind" value={meta.kind} />
          <InfoRow label="Leader" value={renderRef(essential.leader)} />
          <InfoRow label="Headquarters" value={renderRef(essential.headquarters)} />
          <InfoRow label="Size" value={essential.size} />
        </CardContent>
      </Card>
    )
  }

  if (article.type?.toLowerCase() === 'item') {
    return (
      <Card className="w-full bg-[#111] border-[#222]">
        <CardHeader className="bg-[#161616]">
          <CardTitle><Box size={14} className="mr-2 text-yellow-400" /> Item Profile</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <InfoRow label="Item Kind" value={meta.kind} />
          <InfoRow label="Creator" value={renderRef(essential.creator)} />
          <InfoRow label="Current Owner" value={renderRef(essential.currentOwner)} />
        </CardContent>
      </Card>
    )
  }

  // Fallback for other types
  return null
}
