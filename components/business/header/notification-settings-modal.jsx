"use client";

import { Volume2 } from "lucide-react";
import Modal from "@/components/ui/modal";
import AndroidSoundTip from "./android-sound-tip";
import RingLibrary from "./ring-library";
import PushStatus from "./push-status";

/*
 * Everything about alerts in one place, opened from the gear in the bell:
 * whether this device gets background alerts, a test, a sample of the ring, and
 * how to set a louder sound for the phone.
 */
export default function NotificationSettingsModal({
  open,
  onClose,
  push,
  previewRing,
}) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Notification settings"
      description="Control how new orders, bookings and payments reach this device."
      maxWidth="max-w-md"
      footer={null}
    >
      <div className="space-y-5">
        <section>
          <h3 className="mb-1.5 text-xs font-bold text-neutral-900">
            Alerts on this device
          </h3>
          <div className="overflow-hidden rounded-lg border border-neutral-200">
            <PushStatus push={push} />
          </div>
        </section>

        <section>
          <h3 className="mb-1.5 text-xs font-bold text-neutral-900">
            Ring sound
          </h3>
          <p className="mb-2 text-xs text-neutral-600">
            While the dashboard is open, a new order rings with this sound.
          </p>
          <button
            type="button"
            onClick={previewRing}
            className="flex items-center gap-1.5 rounded-md border border-input bg-secondary px-2.5 py-1.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary/80"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Play sample ring
          </button>
        </section>

        <section>
          <h3 className="mb-1.5 text-xs font-bold text-neutral-900">
            When the app is closed or the phone is locked
          </h3>
          <RingLibrary />
          <div className="mt-3">
            <AndroidSoundTip />
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            iPhone plays its default notification sound here; web apps cannot
            change it.
          </p>
        </section>
      </div>
    </Modal>
  );
}
