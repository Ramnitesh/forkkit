"use client";

/* Top up, cancel and delete dialogs for a membership. */

import { Button } from "@/components/ui/button";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { inr } from "./format";

export function MembershipDialogs({
  topup,
  setTopup,
  membershipBusy,
  saveTopup,
  topupAmount,
  setTopupAmount,
  topupPayment,
  setTopupPayment,
  pendingCancel,
  setPendingCancel,
  confirmCancelMembership,
  pendingWithdraw,
  setPendingWithdraw,
  confirmWithdraw,
  pendingDelete,
  setPendingDelete,
  confirmDeleteMembership,
}) {
  return (
    <>
      {topup && (
        <Modal
          open={Boolean(topup)}
          onClose={() => setTopup(null)}
          maxWidth="max-w-md"
          title="Top up membership"
          description={`Add credit to ${topup.planName}. Current credit: ${inr(topup.remaining)}.`}
          saveType="submit"
          formId="membership-topup-form"
          saving={membershipBusy === topup.id}
          saveLabel="Add credit"
        >
          <AsyncSubmitForm
            id="membership-topup-form"
            onSubmit={saveTopup}
            className="space-y-4"
          >
            <div>
              <Label>Amount</Label>
              <Input
                type="number"
                min="1"
                value={topupAmount}
                onChange={(event) => setTopupAmount(event.target.value)}
                placeholder="Amount"
                autoFocus
              />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Payment</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={topupPayment === "manual" ? "default" : "outline"}
                  onClick={() => setTopupPayment("manual")}
                >
                  Cash / UPI
                </Button>
                <Button
                  type="button"
                  variant={topupPayment === "wallet" ? "default" : "outline"}
                  onClick={() => setTopupPayment("wallet")}
                >
                  From wallet
                </Button>
              </div>
            </div>
          </AsyncSubmitForm>
        </Modal>
      )}

      {pendingCancel && (
        <Modal
          open={Boolean(pendingCancel)}
          onClose={() => setPendingCancel(null)}
          maxWidth="max-w-md"
          title="Cancel membership?"
          description={`Unused credit on ${pendingCancel.planName} will be lost. This cannot be undone.`}
          footer={
            <>
              <Button variant="outline" onClick={() => setPendingCancel(null)}>
                Keep membership
              </Button>
              <Button
                variant="destructive"
                disabled={membershipBusy === pendingCancel.id}
                onClick={confirmCancelMembership}
              >
                {membershipBusy === pendingCancel.id
                  ? "Cancelling..."
                  : "Cancel membership"}
              </Button>
            </>
          }
        />
      )}

      {pendingWithdraw && (
        <Modal
          open={Boolean(pendingWithdraw)}
          onClose={() => setPendingWithdraw(null)}
          maxWidth="max-w-md"
          title="Withdraw from shared membership?"
          description={`${inr(pendingWithdraw.remaining)} paid and not used on ${pendingWithdraw.planName} goes back to the wallet, and the group due goes up.`}
          footer={
            <>
              <Button variant="outline" onClick={() => setPendingWithdraw(null)}>
                Keep membership
              </Button>
              <Button
                variant="destructive"
                disabled={membershipBusy === pendingWithdraw.id}
                onClick={confirmWithdraw}
              >
                {membershipBusy === pendingWithdraw.id ? "Withdrawing..." : "Withdraw"}
              </Button>
            </>
          }
        />
      )}

      {pendingDelete && (
        <Modal
          open={Boolean(pendingDelete)}
          onClose={() => setPendingDelete(null)}
          maxWidth="max-w-md"
          title="Delete membership?"
          description={`This removes the unused or duplicate ${pendingDelete.planName} membership. Wallet payment and wallet credit for it will be reversed. Memberships linked to an order cannot be deleted.`}
          footer={
            <>
              <Button variant="outline" onClick={() => setPendingDelete(null)}>
                Keep membership
              </Button>
              <Button
                variant="destructive"
                disabled={membershipBusy === pendingDelete.id}
                onClick={confirmDeleteMembership}
              >
                {membershipBusy === pendingDelete.id
                  ? "Deleting..."
                  : "Delete membership"}
              </Button>
            </>
          }
        />
      )}
    </>
  );
}
