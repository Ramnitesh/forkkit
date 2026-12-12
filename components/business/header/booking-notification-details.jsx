export default function BookingNotificationDetails({ meta, customerName }) {
  const details = [
    ["Booking", meta?.bookingType],
    ["Date & time", meta?.when],
    ["Choose your space", meta?.space || "Any"],
    ["Prefer a team member?", meta?.teamMember || "Any"],
    ["Check-out", meta?.checkOut],
    ["Nights", meta?.nights],
    ["Guests", meta?.guests],
    ["Table", meta?.tableNumber],
    ["Occasion", meta?.occasion],
    ["Note", meta?.notes],
  ].filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );

  return (
    <span className="mt-2 grid gap-1 rounded-lg bg-violet-50/70 px-2.5 py-2 text-[10px] leading-snug text-neutral-600">
      <span>
        <span className="font-semibold text-neutral-800">Your details:</span>{" "}
        {customerName || "Customer"}
      </span>
      {details.map(([label, value]) => (
        <span key={label}>
          <span className="font-semibold text-neutral-800">{label}:</span>{" "}
          {String(value)}
        </span>
      ))}
    </span>
  );
}
