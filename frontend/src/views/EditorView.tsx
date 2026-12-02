import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Save, ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export function EditorView() {
  const { worldId, slug } = useParams<{ worldId: string, slug: string }>()
  const [content, setContent] = useState('# ' + (slug?.replace('-', ' ') || 'New Entry') + '\n\nWrite your lore here...')
  
  // Fake wikilink popup state
  const [showPopup, setShowPopup] = useState(false)

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Basic detection for [[
    if (e.key === '[' && e.currentTarget.value.endsWith('[')) {
      setShowPopup(true)
    }
  }

  return (
    <div className="flex flex-col h-full bg-nexus-900">
      <div className="flex items-center justify-between p-4 border-b border-nexus-700 bg-nexus-800">
        <div className="flex items-center space-x-4">
          <Link to={`/w/${worldId}/archive`} className="text-gray-400 hover:text-white p-1 rounded hover:bg-nexus-700 transition-colors">
            <ArrowLeft size={20} />
          </Link>
          <h2 className="font-bold text-lg text-gray-100">{slug}</h2>
        </div>
        <button className="flex items-center space-x-2 bg-nexus-blue hover:bg-blue-600 text-white px-3 py-1.5 rounded text-sm font-medium transition-colors">
          <Save size={16} />
          <span>Save</span>
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Editor Pane */}
        <div className="flex-1 flex flex-col border-r border-nexus-700 relative">
          <textarea
            className="flex-1 w-full p-6 bg-transparent border-none outline-none resize-none font-mono text-gray-300 leading-relaxed"
            value={content}
            onChange={e => setContent(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Start writing..."
          />
          {/* Mock Wikilink Popover */}
          {showPopup && (
            <div className="absolute top-1/2 left-1/4 bg-nexus-800 border border-nexus-700 rounded-md shadow-2xl p-2 w-64 z-10">
              <div className="text-xs text-gray-400 mb-2 px-2 uppercase font-bold tracking-wider">Link Entity</div>
              <button onClick={() => setShowPopup(false)} className="w-full text-left px-3 py-2 text-sm text-gray-200 hover:bg-nexus-blue/20 hover:text-nexus-blue rounded transition-colors">
                House Stark
              </button>
              <button onClick={() => setShowPopup(false)} className="w-full text-left px-3 py-2 text-sm text-gray-200 hover:bg-nexus-blue/20 hover:text-nexus-blue rounded transition-colors">
                Jon Snow
              </button>
            </div>
          )}
        </div>

        {/* Live Preview / Inspector Sidebar */}
        <div className="w-1/3 min-w-[300px] flex flex-col bg-nexus-800">
          <div className="p-4 border-b border-nexus-700 bg-nexus-900/50">
            <h3 className="font-semibold text-gray-300">Live Preview</h3>
          </div>
          <div className="p-6 text-gray-300 prose prose-invert overflow-auto flex-1">
            <p>Write your lore here...</p>
          </div>
          <div className="p-4 border-t border-nexus-700 bg-nexus-900/50">
            <h3 className="font-semibold text-gray-300 mb-2">Relations (0)</h3>
            <p className="text-sm text-gray-500">No relations defined yet.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
