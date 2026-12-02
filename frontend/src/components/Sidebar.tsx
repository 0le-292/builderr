import { useEffect } from 'react'
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom'
import { useUIStore } from '../store/uiStore'
import { 
  Search, BookOpen, Map, Clock, FileText, Image as ImageIcon, Lock, 
  Settings, ChevronRight, ChevronDown, ChevronLeft, Menu, Users, Network, 
  GitMerge, PenTool, Calendar, Book, Flag, LayoutTemplate, Grid, LayoutDashboard, Globe
} from 'lucide-react'

export function Sidebar() {
  const { 
    sidebarOpen, 
    expandedCategories, 
    toggleCategory, 
    activeSubMenu, 
    toggleSubMenu 
  } = useUIStore()
  
  const { worldId } = useParams<{ worldId: string }>()
  const location = useLocation()
  const navigate = useNavigate()

  if (!worldId) return null

  useEffect(() => {
    if (location.pathname.includes('/archive') && activeSubMenu !== 'articles') {
      toggleSubMenu('articles')
    }
  }, [location.pathname, activeSubMenu, toggleSubMenu])

  const isExactActive = (path: string) => location.pathname === path

  const NavItem = ({ icon: Icon, label, onClick, isActive, isSubMenu = false }: any) => (
    <button 
      onClick={onClick}
      className={`w-full flex items-center space-x-3 p-2 rounded transition-colors ${
        isActive 
          ? 'bg-[#2a2a2a] text-white border-l-2 border-green-600' 
          : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-gray-200 border-l-2 border-transparent'
      } ${isSubMenu ? 'pl-8' : ''}`}
      title={!sidebarOpen ? label : undefined}
    >
      <Icon size={18} className="shrink-0" />
      {sidebarOpen && <span className="text-sm text-left truncate">{label}</span>}
    </button>
  )

  const NavLinkItem = ({ icon: Icon, label, to, isSubMenu = false }: any) => {
    const isActive = isExactActive(to) || (to !== `/w/${worldId}` && location.pathname.startsWith(to))
    return (
      <Link 
        to={to}
        className={`w-full flex items-center space-x-3 p-2 rounded transition-colors ${
          isActive 
            ? 'bg-[#2a2a2a] text-white border-l-2 border-green-600' 
            : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-gray-200 border-l-2 border-transparent'
        } ${isSubMenu ? 'pl-8' : ''}`}
        title={!sidebarOpen ? label : undefined}
      >
        <Icon size={18} className="shrink-0" />
        {sidebarOpen && <span className="text-sm text-left truncate">{label}</span>}
      </Link>
    )
  }

  const CollapsibleGroup = ({ label, children }: any) => {
    const isExpanded = expandedCategories[label]
    return (
      <div className="mb-2">
        <button 
          onClick={() => toggleCategory(label)}
          className="w-full flex items-center justify-between p-2 text-gray-400 hover:bg-[#1a1a1a] hover:text-gray-200 rounded transition-colors"
        >
          <div className="flex items-center space-x-3">
            <LayoutTemplate size={18} className="shrink-0 opacity-0 hidden" /> {/* spacer */}
            {sidebarOpen && <span className="text-[11px] font-bold uppercase tracking-widest">{label}</span>}
          </div>
          {sidebarOpen && (isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
        </button>
        {isExpanded && sidebarOpen && (
          <div className="mt-1 space-y-1">
            {children}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={`flex flex-col bg-[#111111] border-r border-[#222] transition-all duration-300 h-full overflow-hidden ${sidebarOpen ? 'w-56' : 'w-16'} z-20 shrink-0`}>
      {/* Brand Header */}
      <div className="flex items-center justify-center p-4 border-b border-[#222] h-14 shrink-0">
        {sidebarOpen ? (
          <span className="font-bold text-white text-lg tracking-wide uppercase">Worldbuilder</span>
        ) : (
          <span className="font-bold text-white text-lg">W</span>
        )}
      </div>
      
      {/* Search Bar */}
      <div className="p-2 border-b border-[#222]">
        <button className="w-full flex items-center justify-between p-2 bg-[#1a1a1a] text-gray-400 hover:text-white rounded border border-[#2a2a2a] transition-colors">
          <div className="flex items-center space-x-2">
            <Search size={16} />
            {sidebarOpen && <span className="text-sm">Search</span>}
          </div>
          {sidebarOpen && <span className="text-[10px] bg-[#222] px-1 rounded border border-[#333]">Ctrl+K</span>}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden py-2 scrollbar-thin scrollbar-thumb-[#333] scrollbar-track-transparent">
        <nav className="px-2 space-y-1 mb-4">
          <NavLinkItem to={`/w/${worldId}`} icon={LayoutDashboard} label="Dashboard" />
          
          {/* Articles opens the Sub-Menu Tree, doesn't route directly */}
          <NavItem 
            icon={BookOpen} 
            label="Articles" 
            isActive={activeSubMenu === 'articles'} 
            onClick={() => toggleSubMenu('articles')} 
          />
          
          <NavLinkItem to={`/w/${worldId}/maps`} icon={Map} label="Maps" />
          <NavLinkItem to={`/w/${worldId}/timelines`} icon={Clock} label="Timelines" />
          <NavLinkItem to={`/w/${worldId}/manuscripts`} icon={FileText} label="Manuscripts" />
          <NavLinkItem to={`/w/${worldId}/images`} icon={ImageIcon} label="Images" />
          <NavLinkItem to={`/w/${worldId}/secrets`} icon={Lock} label="Secrets" />
        </nav>

        {/* Collapsible: Visualizations */}
        <div className="px-2">
          <CollapsibleGroup label="Visualizations">
            <NavLinkItem to={`/w/${worldId}/graphs/family-tree`} icon={Users} label="Family Trees" isSubMenu />
            <NavLinkItem to={`/w/${worldId}/graphs/org-chart`} icon={GitMerge} label="Org Charts" isSubMenu />
            <NavLinkItem to={`/w/${worldId}/graphs/diplomacy`} icon={Network} label="Diplomacy Webs" isSubMenu />
            <NavLinkItem to={`/w/${worldId}/graphs/whiteboard`} icon={PenTool} label="Mind Maps" isSubMenu />
          </CollapsibleGroup>
        </div>

        {/* Collapsible: Advanced Tools */}
        <div className="px-2">
          <CollapsibleGroup label="Advanced Tools">
            <NavLinkItem to={`/w/${worldId}/calendars`} icon={Calendar} label="Calendars" isSubMenu />
            <NavLinkItem to={`/w/${worldId}/chronicles`} icon={Book} label="Chronicles" isSubMenu />
            <NavLinkItem to={`/w/${worldId}/events`} icon={Flag} label="Historical Events" isSubMenu />
            <NavLinkItem to={`/w/${worldId}/tables`} icon={Grid} label="Tables" isSubMenu />
          </CollapsibleGroup>
        </div>
      </div>

      {/* Footer Settings */}
      <div className="p-2 border-t border-[#222] shrink-0">
        <NavLinkItem to={`/w/${worldId}/config`} icon={Settings} label="World Configuration" />
        <NavLinkItem to={`/w/${worldId}/view`} icon={Globe} label="View World" />
      </div>
    </div>
  )
}
