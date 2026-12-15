import { ComingSoonCard } from "./coming-soon-card";

/* Where the legal details printed on invoices will live. */
export function TaxSection() {
  return (
    <div className="space-y-4">
      <ComingSoonCard
        title="GST details"
        description="Tax details for GST invoices."
        items={["GSTIN", "Tax rates", "HSN / SAC codes"]}
      />
      <ComingSoonCard
        title="Registered business details"
        description="The official details of your business, for invoices and verification."
        items={[
          "Legal business name",
          "PAN and registration numbers, such as FSSAI",
          "Registered address",
        ]}
      />
      <ComingSoonCard
        title="Signature and stamp"
        description="Add an authorised signature and business stamp to your invoices."
      />
    </div>
  );
}
