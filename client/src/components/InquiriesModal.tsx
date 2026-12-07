import { useState } from 'react';
import { formatINR, type InquiryStatus, type VisitInquiry } from '@findmyflat/shared';
import { Calendar, Check, MapPin, MessageSquare, X } from 'lucide-react';

interface InquiriesModalProps {
  open: boolean;
  sent: VisitInquiry[];
  received: VisitInquiry[];
  onClose: () => void;
  onSelectListing: (id: string) => void;
  onUpdateStatus: (id: string, status: Exclude<InquiryStatus, 'pending'>, note?: string) => Promise<void>;
}

export function InquiriesModal({
  open,
  sent,
  received,
  onClose,
  onSelectListing,
  onUpdateStatus,
}: InquiriesModalProps) {
  const [tab, setTab] = useState<'sent' | 'received'>(received.length > 0 ? 'received' : 'sent');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  if (!open) return null;

  const items = tab === 'sent' ? sent : received;

  const handleAction = async (id: string, status: Exclude<InquiryStatus, 'pending'>) => {
    setBusyId(id);
    try {
      await onUpdateStatus(id, status, notes[id]?.trim() || undefined);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet inquiries-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Visit requests">
        <div className="modal-head">
          <h2>Visit Requests</h2>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="drawer-tabs" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={tab === 'sent' ? 'active' : ''}
              onClick={() => setTab('sent')}
            >
              Sent ({sent.length})
            </button>
            <button
              type="button"
              className={tab === 'received' ? 'active' : ''}
              onClick={() => setTab('received')}
            >
              Owner Inbox ({received.length})
            </button>
          </div>

          {items.length === 0 ? (
            <div className="empty-box" style={{ paddingBlock: 28 }}>
              <MessageSquare size={26} />
              <p>
                {tab === 'sent'
                  ? 'You have not requested any visits yet. Open any Nagpur listing to schedule a visit.'
                  : 'No incoming visit requests for your posted properties yet.'}
              </p>
            </div>
          ) : (
            <div className="inquiries-list">
              {items.map((inq) => (
                <article key={inq.id} className="inquiry-card">
                  <div className="inquiry-head">
                    <button
                      type="button"
                      className="link-btn inquiry-title"
                      onClick={() => {
                        onSelectListing(inq.listing_id);
                        onClose();
                      }}
                    >
                      <MapPin size={13} />
                      <span>
                        {inq.listing_title ?? inq.listing_id}
                        {inq.locality_name ? ` · ${inq.locality_name}` : ''}
                        {inq.listing_rent != null ? ` (${formatINR(inq.listing_rent, 'rent')})` : ''}
                      </span>
                    </button>
                    <span className={`inquiry-status status-${inq.status}`}>{inq.status}</span>
                  </div>

                  <div className="inquiry-meta">
                    <span>
                      <Calendar size={12} /> Preferred visit: <strong>{inq.preferred_date}</strong>
                    </span>
                    {tab === 'received' && inq.tenant_name && (
                      <span>
                        From: <strong>{inq.tenant_name}</strong> ({inq.tenant_email}
                        {inq.tenant_phone ? ` · ${inq.tenant_phone}` : ''})
                      </span>
                    )}
                  </div>

                  <p className="inquiry-msg">{inq.message}</p>

                  {inq.owner_note && (
                    <p className="inquiry-note">Owner note: {inq.owner_note}</p>
                  )}

                  {inq.status === 'pending' && tab === 'sent' && (
                    <div className="inquiry-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busyId === inq.id}
                        onClick={() => handleAction(inq.id, 'cancelled')}
                      >
                        Cancel request
                      </button>
                    </div>
                  )}

                  {inq.status === 'pending' && tab === 'received' && (
                    <div className="inquiry-reply">
                      <input
                        type="text"
                        placeholder="Optional note (e.g. Call 30 mins before visiting)"
                        value={notes[inq.id] ?? ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [inq.id]: e.target.value }))}
                      />
                      <div className="inquiry-actions">
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busyId === inq.id}
                          onClick={() => handleAction(inq.id, 'accepted')}
                        >
                          <Check size={14} /> Accept
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={busyId === inq.id}
                          onClick={() => handleAction(inq.id, 'declined')}
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
