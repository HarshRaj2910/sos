const SERVICES_ROW_TOP = [
  { label: 'Police', src: '/services/police.jpg', badge: 'bg-navy/90 text-white' },
  { label: 'Fire Station', src: '/services/fire-station.jpg', badge: 'bg-emergency/90 text-white' },
  { label: 'Ambulance', src: '/services/ambulance.jpg', badge: 'bg-safe/90 text-white' },
  { label: 'Rescue Team', src: '/services/rescue-team.jpg', badge: 'bg-amber/95 text-navy' },
];

const SERVICES_ROW_BOTTOM = [
  { label: 'Rescue Team', src: '/services/rescue-team.jpg', badge: 'bg-amber/95 text-navy' },
  { label: 'Ambulance', src: '/services/ambulance.jpg', badge: 'bg-safe/90 text-white' },
  { label: 'Fire Station', src: '/services/fire-station.jpg', badge: 'bg-emergency/90 text-white' },
  { label: 'Police', src: '/services/police.jpg', badge: 'bg-navy/90 text-white' },
];

function FlowRow({ items, direction }) {
  // Duplicate array so the 50% translate3d marquee loops seamlessly with zero gap
  const loopItems = [...items, ...items];

  return (
    <div className="flex w-max">
      <div
        className={`flex gap-4 sm:gap-5 pr-4 sm:pr-5 ${
          direction === 'left' ? 'lifelink-flow-left' : 'lifelink-flow-right'
        }`}
      >
        {loopItems.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className="relative w-56 sm:w-72 md:w-80 aspect-[16/10] rounded-card overflow-hidden shadow-card border border-white/80 shrink-0 bg-white"
          >
            <img
              src={item.src}
              alt={item.label}
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <span
              className={`absolute bottom-2.5 left-2.5 text-xs font-bold tracking-wide px-2.5 py-0.5 rounded-full backdrop-blur-sm shadow-sm ${item.badge}`}
            >
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Subtle 25% visibility two-row drifting background behind the SOS front page
 * showing Police, Fire Station, Ambulance, and Rescue Team.
 */
export function ServiceFlowBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-x-0 top-16 bottom-0 z-0 overflow-hidden flex flex-col justify-center gap-5 sm:gap-7 py-6 opacity-25"
    >
      <FlowRow items={SERVICES_ROW_TOP} direction="left" />
      <FlowRow items={SERVICES_ROW_BOTTOM} direction="right" />
    </div>
  );
}
