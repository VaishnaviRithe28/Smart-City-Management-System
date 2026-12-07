import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { getSafetyReportImageBlob } from '../../services/safetyService.js'

/**
 * Authenticated image loader for safety report photographs. The endpoint is
 * protected, so the blob is fetched with the JWT and rendered from an object
 * URL instead of using a plain <img src>.
 */
export default function SafetyImage({
  reportId,
  image,
  alt,
  className = '',
  placeholderClassName = '',
}) {
  const [src, setSrc] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    let objectUrl

    if (!reportId || !image?.id) {
      setSrc(null)
      return undefined
    }

    setSrc(null)
    setFailed(false)
    getSafetyReportImageBlob(reportId, image.id)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setSrc(objectUrl)
      })
      .catch(() => {
        if (active) setFailed(true)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [reportId, image?.id])

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400 ${placeholderClassName}`}
      >
        <ImageOff className="h-5 w-5" />
        <span className="text-xs">Image unavailable</span>
      </div>
    )
  }

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-xs text-slate-400 ${placeholderClassName}`}
      >
        Loading image…
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt ?? image.original_name ?? 'Safety report image'}
      className={className}
      loading="lazy"
    />
  )
}
