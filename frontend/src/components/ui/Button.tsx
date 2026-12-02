import React from 'react'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'outline' | 'ghost'
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'default', ...props }, ref) => {
    const baseStyles = 'inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nexus-blue disabled:pointer-events-none disabled:opacity-50 h-10 px-4 py-2'
    const variants = {
      default: 'bg-nexus-blue text-white hover:bg-blue-600',
      outline: 'border border-nexus-700 bg-transparent hover:bg-nexus-800 text-gray-100',
      ghost: 'hover:bg-nexus-800 hover:text-gray-100 text-gray-400'
    }
    
    return (
      <button ref={ref} className={`${baseStyles} ${variants[variant]} ${className}`} {...props} />
    )
  }
)
Button.displayName = 'Button'
