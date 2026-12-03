export type OrbStatus = 'online' | 'busy' | 'away' | 'offline';

export const ORB_COLORS: Record<OrbStatus, string> = {
  online: '#4cd44c',
  busy: '#e03c31',
  away: '#f2b632',
  offline: '#9aa4ad',
};

export const LUNA = {
  titleTop: '#3d8eed',
  titleBottom: '#0a58c9',
  listBg: '#eef4fd',
  ink: '#16324f',
  border: '#7ba6df',
};
