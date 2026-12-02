import React from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useParams } from 'react-router-dom'
import { Entity } from '../../api/entities'

interface WikiRendererProps {
  content: string
  allEntities: Entity[]
}

export function WikiRenderer({ content, allEntities }: WikiRendererProps) {
  const { worldId } = useParams<{ worldId?: string }>()
  const worldParam = worldId || ''

  // Pre-process markdown to convert [[Text|Slug]] and [[Text]] to standard markdown links
  // We use a special custom scheme 'wiki://' to intercept it in ReactMarkdown components
  const processWikiLinks = (text: string) => {
    // Match [[Text|Slug]] or [[Text]]
    const regex = /\[\[(.*?)(?:\|(.*?))?\]\]/g
    return text.replace(regex, (match, textPart, slugPart) => {
      let targetSlug = slugPart?.trim()
      const displayText = textPart.trim()

      if (targetSlug) {
        // Validate that the explicit slug actually exists
        const slugExists = allEntities.some(e => e.slug === targetSlug)
        if (!slugExists) {
          targetSlug = undefined
        }
      } else {
        // Try to resolve by name
        // 1. Exact match
        const exactMatches = allEntities.filter(e => e.name === displayText)
        
        if (exactMatches.length === 1) {
          targetSlug = exactMatches[0].slug
        } else if (exactMatches.length === 0) {
          // 2. Case-insensitive fallback
          const ciMatches = allEntities.filter(e => e.name?.toLowerCase() === displayText.toLowerCase())
          if (ciMatches.length === 1) {
            targetSlug = ciMatches[0].slug
          }
        }
        // If length > 1, it is ambiguous and deliberately remains unresolved (broken link)
      }

      if (targetSlug) {
        return `[${displayText}](wiki://${targetSlug})`
      } else {
        // Broken link
        return `[${displayText}](broken://${displayText})`
      }
    })
  }

  const processedContent = processWikiLinks(content || '')

  return (
    <div className="prose prose-invert prose-blue max-w-none prose-p:leading-relaxed prose-headings:text-gray-100 prose-a:text-blue-400 hover:prose-a:text-blue-300">
      <ReactMarkdown
        components={{
        a: ({ node, href, children, ...props }) => {
          if (href?.startsWith('wiki://')) {
            const targetSlug = href.replace('wiki://', '')
            return (
              <Link 
                to={`/w/${worldParam}/archive/${targetSlug}`} 
                className="text-blue-400 hover:text-blue-300 hover:underline font-medium transition-colors"
              >
                {children}
              </Link>
            )
          } else if (href?.startsWith('broken://')) {
            return (
              <span 
                className="text-red-400/80 border-b border-red-400/30 cursor-help transition-colors hover:text-red-400 hover:border-red-400"
                title="Page not found"
              >
                {children}
              </span>
            )
          }
          // Standard external or absolute links
          return <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline" {...props}>{children}</a>
        }
      }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  )
}
