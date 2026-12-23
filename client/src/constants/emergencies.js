export const EMERGENCY_TYPES = [
  { value: 'unknown', label: 'Not sure yet' },
  { value: 'fire', label: 'Fire / Smoke / Gas Leak' },
  { value: 'medical', label: 'Medical Emergency' },
  { value: 'accident', label: 'Road / Other Accident' },
  { value: 'flood', label: 'Flood' },
  { value: 'cyclone', label: 'Cyclone / Storm' },
  { value: 'building_collapse', label: 'Building Collapse' },
  { value: 'blood_request', label: 'Urgent Blood Request' },
];

export const EMERGENCY_LABEL_MAP = EMERGENCY_TYPES.reduce((acc, item) => {
  acc[item.value] = item.label;
  return acc;
}, {});

export const SEVERITY_STYLES = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-100 text-orange-800 border border-orange-200',
  medium: 'bg-amber-100 text-amber-800 border border-amber-200',
  low: 'bg-slate-100 text-slate-700 border border-slate-200',
};
