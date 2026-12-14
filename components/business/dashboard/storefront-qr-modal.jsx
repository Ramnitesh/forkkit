import Modal from "@/components/ui/modal";
import { DownloadMenuQR } from "@/components/business/dashboard/lazy";

export default function StorefrontQrModal({
  tenant,
  labels,
  storefrontUrl,
  setShowStorefrontQR,
}) {
  return (
    <Modal
      title={labels.shareTitle}
      description={labels.shareDescription}
      maxWidth="max-w-sm"
      footer={null}
      onClose={() => setShowStorefrontQR(false)}
    >
      {/* QR — unchanged */}
      <div className="mx-auto w-full max-w-[240px]">
        <DownloadMenuQR storefrontUrl={storefrontUrl} tenant={tenant} />
      </div>
    </Modal>
  );
}
