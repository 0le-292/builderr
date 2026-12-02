import { create } from 'zustand'

interface UIState {
  sidebarOpen: boolean
  toggleSidebar: () => void
  setSidebarOpen: (isOpen: boolean) => void
  
  expandedCategories: Record<string, boolean>
  toggleCategory: (category: string) => void
  
  activeSubMenu: string | null
  setActiveSubMenu: (menu: string | null) => void
  toggleSubMenu: (menu: string) => void
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (isOpen) => set({ sidebarOpen: isOpen }),
  
  expandedCategories: { 'Visualizations': true, 'Advanced Tools': false },
  toggleCategory: (category) => set((state) => ({
    expandedCategories: {
      ...state.expandedCategories,
      [category]: !state.expandedCategories[category]
    }
  })),
  
  activeSubMenu: null,
  setActiveSubMenu: (menu) => set({ activeSubMenu: menu }),
  toggleSubMenu: (menu) => set((state) => ({ 
    activeSubMenu: state.activeSubMenu === menu ? null : menu 
  }))
}))
