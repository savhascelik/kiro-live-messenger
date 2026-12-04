export const PROTOCOL_VERSION = 1;
export const STREAM_VERSION = 1;
export const RELAY_URL = 'wss://livemessenger.flownie.com/ws';
export const AUTH_CONTEXT = 'klm-auth-v1';
export const MAX_CHAT_CHARS = 280; // code points, after sanitizing
export const MAX_CHAT_LINES = 6;
export const MAX_RAW_TEXT_CHARS = 1120; // guard cap before sanitizing (4 x 280 UTF-16 units)
export const MAX_PERSONAL_MESSAGE_CHARS = 80;
export const MAX_STREAM_PROMPT_CHARS = 500;
export const MAX_FRAME_BYTES = 4096; // client to relay
export const MAX_SERVER_FRAME_BYTES = 262144; // relay to client
export const HANDLE_PATTERN = /^[a-z0-9_]{3,20}$/;
export const RESERVED_HANDLES: readonly string[] = [
  'admin',
  'administrator',
  'kiro',
  'system',
  'support',
  'root',
  'mod',
  'moderator',
  'flownie',
  'relay',
  'server',
  'official',
  'staff',
  'null',
  'undefined',
];
export const GUEST_PREFIX = 'guest'; // claimed handles may not start with it (avoids look-alike system accounts)
export const CHAT_RATE = { capacity: 5, refillMs: 2000 };
export const FRAME_RATE = { capacity: 20, refillMs: 500 };
export const SEARCH_RATE = { capacity: 5, refillMs: 6000 };
export const CONNECT_RATE = { capacity: 24, refillMs: 6000 }; // new connections per IP
export const CONTACT_REQUEST_RATE = { capacity: 5, refillMs: 720000 }; // 5 burst, then 1 per 12 min
export const CONTACT_REQUEST_RESEND_MS = 86400000; // same sender to same target after a decline
export const NUDGE_COOLDOWN_MS = 30000; // per sender and target
export const NUDGE_RECEIVE_MIN_GAP_MS = 10000; // client side: max one shake per 10 s
export const HELLO_TIMEOUT_MS = 10000;
export const HEARTBEAT_MS = 25000;
export const IDLE_TIMEOUT_MS = 70000;
export const MAX_CONNECTIONS_PER_IP = 24; // headroom for shared NAT and Cloudflare POPs
export const MAX_CONNECTIONS_PER_IDENTITY = 4;
export const MAX_CONTACTS = 200;
export const MAX_SEARCH_RESULTS = 20;
export const MAX_DIRECTORY_USERS = 40;
export const MAX_BAD_FRAMES = 3;