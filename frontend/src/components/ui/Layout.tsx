import React from 'react'

export function PageHeader({ title, description, icon: Icon, action }: { title: string, description?: string, icon?: any, action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold text-gray-100 flex items-center">
          {Icon && <Icon className="mr-3 text-blue-500" size={28} />}
          {title}
        </h1>
        {description && <p className="text-gray-400 mt-2">{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  )
}

export function SectionTitle({ title, children }: { title: string, children?: React.ReactNode }) {
  return (
    <div className="mb-6 border-b border-[#2a2a2a] pb-2 flex items-center justify-between">
      <h2 className="text-[11px] tracking-widest text-gray-500 uppercase font-bold">
        {title}
      </h2>
      {children}
    </div>
  )
}

export function EmptyState({ title, description, icon: Icon, action }: { title: string, description: string, icon: any, action?: React.ReactNode }) {
  return (
    <div className="border-2 border-dashed border-[#2a2a2a] rounded-xl p-10 flex flex-col items-center justify-center text-center bg-[#111]">
      <div className="bg-[#1a1a1a] p-4 rounded-full mb-4">
        <Icon size={32} className="text-gray-500" />
      </div>
      <h3 className="text-lg font-bold text-gray-200 mb-2">{title}</h3>
      <p className="text-sm text-gray-400 max-w-sm mb-6">{description}</p>
      {action}
    </div>
  )
}
