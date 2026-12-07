import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, BellOff, CheckCheck } from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import { getApiMessage } from '../../services/api.js'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notificationService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'
import { useToast } from '../../hooks/useToast.js'

const PAGE_SIZE = 15

export default function NotificationsPage() {
  const toast = useToast()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ items: [], total: 0, unread: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await listNotifications({ unreadOnly, page, size: PAGE_SIZE })
      setData(result)
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Could not load notifications.'))
    } finally {
      setLoading(false)
    }
  }, [unreadOnly, page])

  useEffect(() => {
    load()
  }, [load])

  async function toggleRead(notification) {
    setBusyId(notification.id)
    try {
      await markNotificationRead(notification.id, !notification.is_read)
      await load()
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not update the notification.'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarkAll() {
    try {
      const result = await markAllNotificationsRead()
      toast.success(result.message || 'All notifications marked as read.')
      setPage(1)
      await load()
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not mark notifications as read.'))
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Status changes and assignments from the shared complaint workflow.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setUnreadOnly((current) => !current)
              setPage(1)
            }}
          >
            {unreadOnly ? 'Show all' : 'Unread only'}
          </Button>
          <Button onClick={handleMarkAll} disabled={data.unread === 0}>
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3 text-sm text-slate-600">
        <Badge tone="teal">{data.unread} unread</Badge>
        <span>{data.total} total</span>
        {loading && <Spinner label="Refreshing" />}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {!loading && !error && data.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            <BellOff className="h-6 w-6" />
          </span>
          <div>
            <p className="font-bold text-navy-950">
              {unreadOnly ? 'No unread notifications' : 'No notifications yet'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              You will be notified here when a complaint is triaged, assigned, or updated.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {data.items.map((notification) => (
            <Card
              key={notification.id}
              className={notification.is_read ? 'p-4' : 'border-teal-200 bg-teal-50/40 p-4'}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                    notification.is_read
                      ? 'bg-slate-100 text-slate-400'
                      : 'bg-teal-100 text-teal-700'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-navy-950">{notification.title}</p>
                    <Badge tone={notification.is_read ? 'slate' : 'teal'}>
                      {notification.category}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      {formatDateTime(notification.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{notification.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {notification.link && (
                      <Link
                        to={notification.link}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                      >
                        Open related record
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleRead(notification)}
                      disabled={busyId === notification.id}
                      className="focus-ring text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:text-slate-300"
                    >
                      {busyId === notification.id
                        ? 'Updating…'
                        : notification.is_read
                          ? 'Mark as unread'
                          : 'Mark as read'}
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {data.total > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
