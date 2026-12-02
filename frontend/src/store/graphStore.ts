import { create } from 'zustand'

export interface PersistedNodeState {
  x: number
  y: number
  isPinned: boolean
}

interface GraphState {
  // Key format: `${worldId}_${viewId}_${canvasMode}`
  layoutStates: Record<string, Record<string, PersistedNodeState>>
  saveLayoutState: (key: string, nodeStates: Record<string, PersistedNodeState>) => void
  getLayoutState: (key: string) => Record<string, PersistedNodeState> | undefined
}

// In-memory fallback for Canvas Layout Persistence until Backend API is connected.
// Does NOT use localStorage to avoid sandbox/iframe security issues.
export const useGraphStore = create<GraphState>((set, get) => ({
  layoutStates: {},
  saveLayoutState: (key, nodeStates) => set((state) => ({
    layoutStates: {
      ...state.layoutStates,
      [key]: nodeStates
    }
  })),
  getLayoutState: (key) => get().layoutStates[key]
}))
