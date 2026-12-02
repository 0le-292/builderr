import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { MainLayout } from './layouts/MainLayout'
import { GlobalDashboard } from './views/GlobalDashboard'
import { WorldDashboard } from './views/WorldDashboard'
import { WorldConfiguration } from './views/WorldConfiguration'
import { ArchiveList } from './views/ArchiveList'
import { ArticleView } from './views/ArticleView'
import { FamilyTree } from './views/graphs/FamilyTree'
import { DiplomacyWeb } from './views/graphs/DiplomacyWeb'

// Placeholders for remaining views
const GraphIndex = () => <div className="p-8">Graph Views Placeholder</div>

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<GlobalDashboard />} />
        
        {/* World-scoped routes */}
        <Route path="/w/:worldId" element={<MainLayout />}>
          <Route index element={<WorldDashboard />} />
          <Route path="archive" element={
            <div className="h-full w-full flex flex-col items-center justify-center text-gray-500 bg-[#111]">
              <div className="w-16 h-16 mb-4 opacity-20">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              </div>
              Select an article from the tree to begin reading or editing.
            </div>
          } />
          <Route path="archive/:slug" element={<ArticleView />} />
          <Route path="graphs">
            <Route index element={<GraphIndex />} />
            <Route path="family-tree" element={<FamilyTree />} />
            <Route path="diplomacy" element={<DiplomacyWeb />} />
            <Route path="org-chart" element={<div className="p-8">Org Chart View (WIP)</div>} />
            <Route path="whiteboard" element={<div className="p-8">Mind Map View (WIP)</div>} />
          </Route>
          <Route path="config" element={<WorldConfiguration />} />
        </Route>
        
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
