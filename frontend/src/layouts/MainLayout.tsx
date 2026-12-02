import { Outlet } from 'react-router-dom'
import { Sidebar } from '../components/Sidebar'
import { ArchiveList } from '../views/ArchiveList'
import { useUIStore } from '../store/uiStore'
import { WorldProvider } from '../contexts/WorldContext'

export function MainLayout() {
  const { activeSubMenu } = useUIStore()

  return (
    <WorldProvider>
      <div className="flex h-screen w-full bg-[#141414] text-gray-100 overflow-hidden">
        <Sidebar />
        
        {/* Sub-Sidebar / Second Tab */}
        {activeSubMenu === 'articles' && <ArchiveList />}

        <main className="flex-1 flex flex-col h-full overflow-hidden relative shadow-2xl z-0">
          {/* Page Content */}
          <div className="flex-1 overflow-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </WorldProvider>
  )
}
