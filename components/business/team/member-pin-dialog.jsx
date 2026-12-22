"use client";

import { useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { token } from "@/components/business/team/helpers";

/*
 * Generates a login PIN for a member and shows it once. Returns the action to start
 * it and the dialog to render. The old PIN stops working as soon as a new one is made.
 */
export default function useMemberPin({ confirm }) {
  const [shown, setShown] = useState(null);

  const generate = async (member) => {
    const ok = await confirm({
      title: "Generate a new PIN?",
      message: `${member.name || "This member"}'s current PIN will stop working. The new PIN is shown once.`,
      confirmText: "Generate",
      destructive: false,
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/business/team/${member.id}/pin`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token()}` },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to generate a PIN");
      setShown({ name: member.name, phone: member.phone, pin: payload.pin });
    } catch (e) {
      toast.error(e.message);
    }
  };

  const dialog = shown ? (
    <Modal
      open
      placement="center"
      maxWidth="max-w-sm"
      title="Login PIN"
      onClose={() => setShown(null)}
      footer={<Button onClick={() => setShown(null)}>Done</Button>}
    >
      <div className="space-y-3 text-center">
        <KeyRound className="mx-auto h-6 w-6 text-primary" />
        <p className="text-sm text-muted-foreground">
          Give this PIN to {shown.name || "the member"}. They sign in at /business/login with their phone number and this PIN.
          It will not be shown again.
        </p>
        <p className="text-4xl font-bold tracking-[0.4em] tabular-nums text-foreground">{shown.pin}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigator.clipboard?.writeText(shown.pin).then(() => toast.success("PIN copied"))}
        >
          <Copy className="mr-1.5 h-4 w-4" />
          Copy PIN
        </Button>
      </div>
    </Modal>
  ) : null;

  return { generate, dialog };
}
