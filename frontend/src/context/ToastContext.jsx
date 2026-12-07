import { useCallback, useMemo, useState } from 'react'
import { CheckCircle2, X, XCircle } from 'lucide-react'
import { ToastContext } from './ToastContextDefinition.js'

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const push = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
      setToasts((current) => [...current, { id, message, type }])
    },
    [],
  )

  const value = useMemo(
    () => ({
      success: (message) => push(message, 'success'),
      error: (message) => push(message, 'error'),
      info: (message) => push(message, 'info'),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[1000] flex w-full max-w-sm flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-card ${
              toast.type === 'error' ? 'border-rose-200' : 'border-teal-200'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="mt-0.5 h-5 w-5 text-rose-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-teal-600" />
            )}
            <p className="flex-1 text-sm text-slate-700">{toast.message}</p>
            <button
              type="button"
              aria-label="Dismiss notification"
              className="focus-ring rounded p-0.5 text-slate-400 hover:text-slate-700"
              onClick={() => dismiss(toast.id)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

