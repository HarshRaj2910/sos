import { CheckCircle2, Clock, Circle } from 'lucide-react';

const TIMELINE_STEPS = [
  {
    key: 'LOCATION_SAVED',
    label: 'Location saved',
    desc: 'Saved safely on your device',
  },
  {
    key: 'SENT_TO_POLICE',
    label: 'Sent to police',
    desc: 'Routing to nearest police station',
  },
  {
    key: 'RECEIVED',
    label: 'Received',
    desc: 'Confirmed by LifeLink server',
  },
  {
    key: 'ACCEPTED',
    label: 'Help accepted',
    desc: 'A responder accepted your dispatch',
  },
  {
    key: 'COMPLETED',
    label: 'Completed',
    desc: 'Emergency response finished',
  },
];

/**
 * Honest full-screen status timeline.
 * Amber while waiting. Green ONLY when the server explicitly confirms that stage.
 */
export function StatusStepper({ status = 'NOT_SENT', policeNotified = false }) {
  const getStepState = (key) => {
    if (status === 'NOT_SENT') {
      if (key === 'LOCATION_SAVED') return 'waiting';
      return 'pending';
    }
    if (status === 'RECEIVED') {
      if (key === 'LOCATION_SAVED') return 'confirmed';
      if (key === 'SENT_TO_POLICE') return policeNotified ? 'confirmed' : 'waiting';
      if (key === 'RECEIVED') return 'confirmed';
      if (key === 'ACCEPTED') return 'waiting';
      return 'pending';
    }
    if (status === 'ACCEPTED') {
      if (key === 'COMPLETED') return 'waiting';
      return 'confirmed';
    }
    if (status === 'COMPLETED') {
      return 'confirmed';
    }
    return 'pending';
  };

  return (
    <ol className="space-y-3" aria-label="SOS status timeline">
      {TIMELINE_STEPS.map((step, idx) => {
        const state = getStepState(step.key);
        const isLast = idx === TIMELINE_STEPS.length - 1;
        const Icon =
          state === 'confirmed'
            ? CheckCircle2
            : state === 'waiting'
              ? Clock
              : Circle;

        return (
          <li key={step.key} className="flex items-start gap-3.5 relative">
            {/* Connector line */}
            {!isLast && (
              <span
                aria-hidden="true"
                className={`absolute left-[19px] top-10 bottom-[-12px] w-0.5 ${
                  state === 'confirmed' ? 'bg-safe' : 'bg-navy/15'
                }`}
              />
            )}

            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 ${
                state === 'confirmed'
                  ? 'bg-safe text-white border-safe'
                  : state === 'waiting'
                    ? 'bg-amber/15 text-navy border-amber'
                    : 'bg-white text-navy/35 border-navy/15'
              }`}
            >
              <Icon
                className={`w-5 h-5 ${state === 'waiting' ? 'text-amber' : ''}`}
                aria-hidden="true"
              />
            </span>

            <div className="flex-1 pt-1 pb-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-base font-bold ${
                    state === 'pending' ? 'text-navy/45' : 'text-navy'
                  }`}
                >
                  {step.label}
                </span>
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    state === 'confirmed'
                      ? 'bg-safe/15 text-navy border border-safe/40'
                      : state === 'waiting'
                        ? 'bg-amber/20 text-navy border border-amber'
                        : 'bg-surface text-navy/50 border border-navy/10'
                  }`}
                >
                  {state === 'confirmed'
                    ? 'Confirmed'
                    : state === 'waiting'
                      ? 'Waiting'
                      : 'Pending'}
                </span>
              </div>
              <p className="text-sm text-navy/70 mt-0.5">{step.desc}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
