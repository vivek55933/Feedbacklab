import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import {
  Activity,
  Radio,
  Play,
  Pause,
  RefreshCw,
  Search,
  Clock,
  Terminal,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { Modal } from '../components/Modal';

export const LiveEvents: React.FC = () => {
  const { currentProject, currentEnvironment } = useApp();
  const [events, setEvents] = useState<any[]>([]);
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const lastFetchedIdRef = useRef<string | null>(null);

  const fetchLiveEvents = async () => {
    if (!currentProject || !currentEnvironment) {
      setLoading(false);
      return;
    }
    try {
      const data = await api.getEvents(currentProject.id, {
        environmentId: currentEnvironment.id,
        limit: 50,
      });
      setEvents(data);
    } catch (err) {
      console.error('Error fetching live events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveEvents();
    if (!isStreaming) return;

    const interval = setInterval(() => {
      fetchLiveEvents();
    }, 2500); // Poll every 2.5 seconds for true live ingestion

    return () => clearInterval(interval);
  }, [currentProject?.id, currentEnvironment?.id, isStreaming]);

  const filteredEvents = events.filter((e) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      e.eventName.toLowerCase().includes(q) ||
      e.user.toLowerCase().includes(q) ||
      e.origin.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-white tracking-tight">Live Ingestion Console</h2>
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot"></span>
              <span>{isStreaming ? 'STREAMING' : 'PAUSED'}</span>
            </div>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Real-time event stream ingested from connected external websites and applications.
          </p>
        </div>

        {/* Stream controls */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter events..."
              className="bg-slate-900 border border-slate-700/80 rounded-xl pl-9 pr-4 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 w-48"
            />
          </div>

          <button
            onClick={() => setIsStreaming(!isStreaming)}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              isStreaming
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
            }`}
          >
            {isStreaming ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Resume Stream</span>
              </>
            )}
          </button>

          <button
            onClick={fetchLiveEvents}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80"
            title="Manual refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Stream Terminal */}
      <div className="glass-panel rounded-2xl overflow-hidden border border-slate-800">
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-mono">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-indigo-400" />
            <span>INGESTION_FEED // {currentProject?.name} [{currentEnvironment?.name}]</span>
          </div>
          <div>{filteredEvents.length} events buffered</div>
        </div>

        {loading && events.length === 0 ? (
          <div className="flex items-center justify-center h-64 text-slate-400 font-mono text-xs">
            <RefreshCw className="w-4 h-4 animate-spin mr-2 text-indigo-400" />
            <span>Listening for real-time telemetry stream...</span>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs font-mono">
            No events detected yet. Trigger an event from the SDK Playground or connected website to observe real-time ingestion.
          </div>
        ) : (
          <div className="divide-y divide-slate-900 max-h-[600px] overflow-y-auto">
            {filteredEvents.map((event) => (
              <div
                key={event.id}
                onClick={() => setSelectedEvent(event)}
                className="p-3.5 hover:bg-slate-800/40 transition-colors cursor-pointer flex items-center justify-between font-mono text-xs"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      event.eventName.startsWith('feedback_')
                        ? 'bg-indigo-400'
                        : event.eventName.startsWith('session_')
                        ? 'bg-emerald-400'
                        : 'bg-cyan-400'
                    }`}
                  />
                  <span className="font-bold text-slate-100">{event.eventName}</span>
                  <span className="text-slate-500 text-[11px] truncate max-w-xs">
                    user: {event.user}
                  </span>
                  <span className="text-slate-600 text-[11px]">|</span>
                  <span className="text-slate-400 text-[11px] truncate max-w-xs">
                    origin: {event.origin}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-[11px] text-slate-500 shrink-0">
                  <span>{new Date(event.timestamp).toLocaleTimeString()}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Event Payload Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title="Event Telemetry Payload"
        maxWidth="max-w-xl"
      >
        {selectedEvent && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-900 p-3.5 rounded-xl border border-slate-800">
              <div>
                <span className="text-slate-400 font-mono">Event Name:</span>{' '}
                <strong className="text-indigo-400 font-mono">{selectedEvent.eventName}</strong>
              </div>
              <div>
                <span className="text-slate-400 font-mono">Timestamp:</span>{' '}
                <strong className="text-slate-200 font-mono">{new Date(selectedEvent.timestamp).toISOString()}</strong>
              </div>
              <div>
                <span className="text-slate-400 font-mono">Session ID:</span>{' '}
                <strong className="text-slate-200 font-mono text-[11px]">{selectedEvent.sessionId || 'N/A'}</strong>
              </div>
              <div>
                <span className="text-slate-400 font-mono">Origin:</span>{' '}
                <strong className="text-slate-200 font-mono">{selectedEvent.origin}</strong>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Properties Payload JSON
              </div>
              <pre className="bg-slate-950 p-4 rounded-xl text-emerald-400 font-mono text-xs overflow-x-auto border border-slate-800">
                {JSON.stringify(selectedEvent.properties, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
