export const DEFAULT_NOTIFICATION_SOUND = "classic";
export const NOTIFICATION_SOUND_EVENT = "indocia:notification-sound-change";

export const NOTIFICATION_SOUNDS = [
  { id: "classic", name: "Classic", description: "The current bright order chime" },
  { id: "urgent", name: "High alert", description: "A sharper, higher-pitched ring" },
  { id: "soft", name: "Soft chime", description: "A gentle three-note sound" },
  { id: "storefront", name: "Storefront", description: "The short customer-side chime" },
  { id: "digital", name: "Digital", description: "A crisp two-tone alert" },
  { id: "off", name: "Off", description: "Mute app and supported push alerts" },
];

const SOUND_MAP = {
  classic: {
    wave: "triangle",
    notes: [
      { frequency: 1046, start: 0, duration: 0.22 },
      { frequency: 1318, start: 0.28, duration: 0.22 },
      { frequency: 1568, start: 0.56, duration: 0.35 },
      { frequency: 1318, start: 1.15, duration: 0.48 },
      { frequency: 1046, start: 1.75, duration: 0.48 },
    ],
  },
  urgent: {
    wave: "square",
    notes: [
      { frequency: 1568, start: 0, duration: 0.2 },
      { frequency: 1976, start: 0.28, duration: 0.2 },
      { frequency: 2093, start: 0.56, duration: 0.45 },
    ],
  },
  soft: {
    wave: "sine",
    notes: [
      { frequency: 523.25, start: 0, duration: 0.26 },
      { frequency: 659.25, start: 0.3, duration: 0.26 },
      { frequency: 783.99, start: 0.6, duration: 0.4 },
    ],
  },
  storefront: {
    wave: "sine",
    notes: [
      { frequency: 784, start: 0, duration: 0.14 },
      { frequency: 1046.5, start: 0.13, duration: 0.17 },
      { frequency: 1318.5, start: 0.27, duration: 0.24 },
    ],
  },
  digital: {
    wave: "sine",
    notes: [
      { frequency: 880, start: 0, duration: 0.16 },
      { frequency: 1320, start: 0.22, duration: 0.16 },
      { frequency: 880, start: 0.52, duration: 0.3 },
    ],
  },
};

function storageKey(userId) {
  return `indocia-notification-sound:${userId || "current"}`;
}

export function isNotificationSound(value) {
  return NOTIFICATION_SOUNDS.some((sound) => sound.id === value);
}

export function readNotificationSound(userId) {
  try {
    const stored = window.localStorage.getItem(storageKey(userId));
    return isNotificationSound(stored)
      ? stored
      : DEFAULT_NOTIFICATION_SOUND;
  } catch (error) {
    console.warn("Could not read notification sound preference:", error);
    return DEFAULT_NOTIFICATION_SOUND;
  }
}

export function rememberNotificationSound(userId, soundId) {
  if (!isNotificationSound(soundId)) {
    throw new Error("Choose a valid notification sound");
  }

  try {
    window.localStorage.setItem(storageKey(userId), soundId);
  } catch (error) {
    console.warn("Could not cache notification sound preference:", error);
  }
  window.dispatchEvent(
    new CustomEvent(NOTIFICATION_SOUND_EVENT, {
      detail: { userId: userId || "current", soundId },
    }),
  );
}

export function playNotificationSound(
  context,
  soundId,
  volume = 0.2,
  onOscillator = () => {},
) {
  const sound = SOUND_MAP[soundId];
  if (!sound || context.state !== "running") return;

  sound.notes.forEach(({ frequency, start, duration }) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const playAt = context.currentTime + start;

    oscillator.type = sound.wave;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, playAt);
    gain.gain.exponentialRampToValueAtTime(volume, playAt + 0.025);
    gain.gain.setValueAtTime(volume, playAt + duration - 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, playAt + duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    onOscillator(oscillator, gain);
    oscillator.start(playAt);
    oscillator.stop(playAt + duration);
  });
}
